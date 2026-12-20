import { Link } from 'react-router-dom';
import { staffApi } from '../api';
import { useLoad } from '../components/ui';
import { hasRole, useStaff } from './StaffApp';

/**
 * Warns staff when candidates can't take part of the test because no question set is ready, for example after
 * the question bank is emptied. Without this, candidates only find out when Start fails.
 */
export function ReadinessWarning() {
  const user = useStaff();
  const { data } = useLoad(() => staffApi.getReadiness(), []);
  if (!data || data.allReady) return null;

  const missing = data.sections.filter((s) => !s.ready);
  const none = missing.length === data.sections.length;
  return (
    <div className="alert alert-warn readiness" role="status">
      <b>{none ? 'Candidates can’t take the test yet: the question bank has no usable sets.' : 'Candidates can’t take every section yet.'}</b>
      <ul>
        {missing.map((s) => (
          <li key={s.code}>
            <b>{s.name}</b>: no active question set with at least {data.minQuestionsPerSet} questions
            {s.code === 'TECH' ? ' in any language' : ''}.
          </li>
        ))}
      </ul>
      <span>
        Candidates who sign in now can’t start {none ? 'any section' : 'these sections'}.{' '}
        {hasRole(user, 'QuestionAuthor')
          ? <Link to="/staff/questions">Add or import questions in the Question bank</Link>
          : 'Ask a question author to add questions'}
        {' '}before inviting candidates.
      </span>
    </div>
  );
}
