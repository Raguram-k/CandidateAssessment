using System.Security.Cryptography;
using System.Text;
using Konscious.Security.Cryptography;
using Microsoft.Extensions.Options;

namespace CandidateAssessment.Infrastructure.Security;

/// <summary>Hashes staff passwords and candidate access codes (FR-2, FR-5).</summary>
public interface ISecretHasher
{
    string Hash(string secret);
    bool Verify(string secret, string encodedHash);
}

/// <summary>Cost settings. Defaults follow the OWASP minimum for Argon2id (19 MiB, 2 passes, 1 lane).</summary>
public class Argon2Options
{
    public const string Section = "Security:Argon2";
    public int MemoryKb { get; set; } = 19 * 1024;
    public int Iterations { get; set; } = 2;
    public int Parallelism { get; set; } = 1;
}

/// <summary>
/// Argon2id with a random 16-byte salt per hash. Stored as
/// <c>argon2id$m=19456,t=2,p=1$&lt;salt&gt;$&lt;hash&gt;</c> so the cost can be raised later
/// without breaking existing hashes.
/// </summary>
public sealed class Argon2SecretHasher(IOptions<Argon2Options> options) : ISecretHasher
{
    private const int SaltBytes = 16;
    private const int HashBytes = 32;
    private const string Prefix = "argon2id";

    public string Hash(string secret)
    {
        var o = options.Value;
        var salt = RandomNumberGenerator.GetBytes(SaltBytes);
        var hash = Compute(secret, salt, o.MemoryKb, o.Iterations, o.Parallelism);
        return $"{Prefix}$m={o.MemoryKb},t={o.Iterations},p={o.Parallelism}${Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
    }

    public bool Verify(string secret, string encodedHash)
    {
        var parts = encodedHash.Split('$');
        if (parts.Length != 4 || parts[0] != Prefix) return false;

        var cost = parts[1].Split(',').Select(p => p.Split('=')).ToDictionary(kv => kv[0], kv => int.Parse(kv[1]));
        var salt = Convert.FromBase64String(parts[2]);
        var expected = Convert.FromBase64String(parts[3]);
        var actual = Compute(secret, salt, cost["m"], cost["t"], cost["p"]);
        return CryptographicOperations.FixedTimeEquals(actual, expected);
    }

    private static byte[] Compute(string secret, byte[] salt, int memoryKb, int iterations, int parallelism)
    {
        using var argon = new Argon2id(Encoding.UTF8.GetBytes(secret))
        {
            Salt = salt,
            MemorySize = memoryKb,
            Iterations = iterations,
            DegreeOfParallelism = parallelism,
        };
        return argon.GetBytes(HashBytes);
    }
}
