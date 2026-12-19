// Sample question bank for the in-browser mock. Invented content; not taken from the old system.
// Each entry: text, four options, index of the correct option. ``` fences mark code.

export type SampleQuestion = [text: string, options: [string, string, string, string], correct: number];

export const APTITUDE: SampleQuestion[] = [
  ['A train 120 m long passes a pole in 6 seconds. What is its speed in km/h?', ['60', '72', '80', '90'], 1],
  ['5 workers finish a job in 12 days. Working at the same rate, how many days do 6 workers need?', ['8', '10', '12', '14'], 1],
  ['What comes next in the series 2, 6, 12, 20, 30, ...?', ['40', '42', '44', '48'], 1],
  ['A price rises by 20% and then falls by 20%. What is the overall change?', ['No change', '4% decrease', '4% increase', '2% decrease'], 1],
  ['What is the average of the first 10 natural numbers?', ['5', '5.5', '6', '10'], 1],
  ['If A:B = 2:3 and B:C = 4:5, what is A:C?', ['8:15', '2:5', '6:5', '4:9'], 0],
  ['What is the simple interest on 5,000 at 8% a year for 3 years?', ['1,000', '1,200', '1,250', '1,500'], 1],
  ['What is the angle between the hour and minute hands of a clock at 3:30?', ['60°', '75°', '90°', '105°'], 1],
  ['If CODE is written as DPEF, how is BOOK written?', ['CPPL', 'CQQL', 'BPPL', 'CPPM'], 0],
  ['Two fair dice are thrown. What is the probability that the total is 7?', ['1/6', '1/12', '5/36', '7/36'], 0],
  ['A shop gives a 10% discount and still makes a 20% profit. If the cost price is 600, what is the marked price?', ['720', '780', '800', '840'], 2],
  ['Pipe A fills a tank in 4 hours and pipe B in 6 hours. How long do both together take?', ['2 h', '2 h 24 min', '2 h 30 min', '5 h'], 1],
];

export const SQL: SampleQuestion[] = [
  ['Which clause filters groups after aggregation?', ['WHERE', 'HAVING', 'GROUP BY', 'ORDER BY'], 1],
  ['How does COUNT(column) differ from COUNT(*)?', ['It counts distinct values only', 'It ignores rows where the column is NULL', 'It is faster but returns the same result', 'There is no difference'], 1],
  ['Which join returns every row from the left table, with matches from the right table where they exist?', ['INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'CROSS JOIN'], 1],
  ['What does this query return for a row where bonus is NULL?\n```\nSELECT name FROM emp WHERE bonus = NULL;\n```', ['The row is returned', 'The row is not returned', 'An error is raised', 'NULL is converted to 0 and compared'], 1],
  ['Which statement removes all rows from a table, keeps its structure and cannot take a WHERE clause?', ['DELETE', 'DROP', 'TRUNCATE', 'REMOVE'], 2],
  ['What does ORDER BY 2 mean here?\n```\nSELECT dept, COUNT(*)\nFROM emp\nGROUP BY dept\nORDER BY 2 DESC;\n```', ['Sort by the second row', 'Sort by the second column in the select list', 'Return only 2 rows', 'Sort by dept twice'], 1],
  ['Which constraint guarantees values are both unique and not NULL?', ['UNIQUE', 'CHECK', 'PRIMARY KEY', 'FOREIGN KEY'], 2],
  ['Which window function ranks rows without leaving gaps after ties?', ['RANK()', 'ROW_NUMBER()', 'DENSE_RANK()', 'NTILE()'], 2],
  ['What is the difference between UNION and UNION ALL?', ['UNION ALL removes duplicates', 'UNION removes duplicates', 'UNION needs the same table', 'There is no difference'], 1],
  ['Which query benefits most from an index on customer_id?', ['SELECT * FROM orders', 'SELECT * FROM orders WHERE customer_id = 42', 'SELECT COUNT(*) FROM orders', 'SELECT * FROM orders ORDER BY created_at'], 1],
];

export const JAVA: SampleQuestion[] = [
  ['What does this print?\n```\nString a = "hi";\nString b = new String("hi");\nSystem.out.println(a == b);\n```', ['true', 'false', 'Compile error', 'hi'], 1],
  ['Which collection keeps insertion order and rejects duplicates?', ['HashSet', 'TreeSet', 'LinkedHashSet', 'ArrayList'], 2],
  ['What is the output?\n```\nint x = 5;\nSystem.out.println(x++ + ++x);\n```', ['10', '11', '12', '13'], 2],
  ['Which keyword stops a method from being overridden?', ['static', 'final', 'private', 'abstract'], 1],
  ['What happens when a checked exception is neither caught nor declared?', ['It is ignored', 'A compile error', 'A runtime warning', 'The JVM exits'], 1],
  ['Which interface must a class implement to be used in a try-with-resources statement?', ['Closeable only', 'AutoCloseable', 'Runnable', 'Serializable'], 1],
  ['What is the default value of an int field in a Java object?', ['null', '0', 'undefined', '-1'], 1],
  ['Which of these is not a valid way to create a thread?', ['Extend Thread', 'Implement Runnable', 'Use an ExecutorService', 'Implement Cloneable'], 3],
  ['What does this print?\n```\nList<Integer> l = List.of(1, 2, 3);\nl.add(4);\nSystem.out.println(l);\n```', ['[1, 2, 3, 4]', '[1, 2, 3]', 'UnsupportedOperationException', 'Compile error'], 2],
  ['Which method must be overridden together with equals() for correct HashMap behaviour?', ['toString()', 'compareTo()', 'hashCode()', 'clone()'], 2],
];

export const PYTHON: SampleQuestion[] = [
  ['What does this print?\n```\nprint(type([]) is list)\n```', ['True', 'False', 'list', 'Error'], 0],
  ['What is the output?\n```\ndef f(x, items=[]):\n    items.append(x)\n    return items\n\nf(1)\nprint(f(2))\n```', ['[2]', '[1, 2]', '[1]', 'Error'], 1],
  ['Which of these is immutable?', ['list', 'dict', 'set', 'tuple'], 3],
  ['What does `3 // 2` evaluate to?', ['1.5', '1', '2', '1.0'], 1],
  ['What is printed?\n```\nprint([i * i for i in range(4) if i % 2])\n```', ['[0, 4]', '[1, 9]', '[1, 4, 9]', '[0, 1, 4, 9]'], 1],
  ['Which keyword creates a generator function?', ['return', 'yield', 'async', 'lambda'], 1],
  ['What does `dict.get("k", 0)` return when "k" is missing?', ['None', 'KeyError', '0', '"k"'], 2],
  ['What is the result of `"abc"[::-1]`?', ['"abc"', '"cba"', '"a"', 'Error'], 1],
  ['Which statement about `is` and `==` is correct?', ['They are identical', '`is` compares identity, `==` compares value', '`==` compares identity', '`is` only works on numbers'], 1],
  ['What does `with open("f.txt") as fh:` guarantee?', ['The file is read fully', 'The file is closed when the block ends', 'The file is created', 'The file is locked'], 1],
];

export const JAVASCRIPT: SampleQuestion[] = [
  ['What does `typeof null` return?', ['"null"', '"object"', '"undefined"', '"number"'], 1],
  ['What is logged?\n```\nconsole.log([1, 2, 3].map(String));\n```', ['["1", "2", "3"]', '[1, 2, 3]', '"1,2,3"', 'Error'], 0],
  ['Which declaration is block-scoped and cannot be reassigned?', ['var', 'let', 'const', 'function'], 2],
  ['What is logged?\n```\nconsole.log(0.1 + 0.2 === 0.3);\n```', ['true', 'false', 'undefined', 'NaN'], 1],
  ['What does `await` do inside an async function?', ['Blocks the whole page', 'Pauses that function until the promise settles', 'Creates a thread', 'Cancels the promise'], 1],
];
