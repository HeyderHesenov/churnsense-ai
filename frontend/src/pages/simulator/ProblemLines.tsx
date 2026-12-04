/**
 * The problems a refusal listed, exactly as the API wrote them. They carry no
 * code to translate by and name fields as the API does, so they stay in the
 * server's English, marked as such; the sentence above them is the page's own.
 */
export function ProblemLines({ problems }: { problems: readonly string[] }) {
  return (
    <ul lang="en">
      {problems.map((problem, i) => (
        // By place: the API may list one problem twice, and the list never reorders.
        <li key={i}>{problem}</li>
      ))}
    </ul>
  );
}
