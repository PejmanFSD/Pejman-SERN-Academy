import { useEffect, useState } from "react";

export default function SchoolDetails({ applicationId, onBack }) {
  const [school, setSchool] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchSchoolDetails = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `/schools/applications/${applicationId}/details`,
          {
            credentials: "include",
          },
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to fetch school details.");
        }

        setSchool(data.school);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchSchoolDetails();
  }, [applicationId]);

  if (loading) {
    return <p>Loading school details...</p>;
  }

  if (error) {
    return (
      <div>
        <p style={{ color: "red" }}>{error}</p>
        <button onClick={onBack}>Back to applications</button>
      </div>
    );
  }

  if (!school) {
    return (
      <div>
        <p>School not found.</p>
        <button onClick={onBack}>Back to applications</button>
      </div>
    );
  }

  return (
    <div>
      <h3>School's Details</h3>

      <div>
        <p>
          <strong>School Name:</strong> {school.school_name}
        </p>

        <p>
          <strong>Principal Name:</strong> {school.principal_username}
        </p>

        <p>
          <strong>Country:</strong> {school.country_name}
        </p>

        <p>
          <strong>City:</strong> {school.city}
        </p>

        <p>
          <strong>Address:</strong> {school.address}
        </p>

        <p>
          <strong>Zip Code:</strong> {school.zip_code || "—"}
        </p>

        <h4>School's Subjects</h4>

        {school.subjects?.length > 0 ? (
          <ul>
            {school.subjects.map((subject) => (
              <li key={subject.subject_id}>
                <strong>{subject.subject_name}</strong> (Category:{" "}
                {subject.category_name})
              </li>
            ))}
          </ul>
        ) : (
          <p>No subjects selected.</p>
        )}
      </div>

      <button onClick={onBack}>Back to applications</button>
    </div>
  );
}
