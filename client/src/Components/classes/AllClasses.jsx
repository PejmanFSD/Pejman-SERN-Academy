import { useEffect, useState } from "react";
import "./AllClasses.css";

export default function AllClasses() {
  const [classes, setClasses] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchClasses = async () => {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `/principal/classes/approved?page=${currentPage}`,
          {
            method: "GET",
            credentials: "include",
          },
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || "Failed to retrieve approved classes.",
          );
        }

        setClasses(data.classes);
        setTotalPages(data.totalPages);
      } catch (err) {
        setError(err.message || "Something went wrong.");
      } finally {
        setLoading(false);
      }
    };

    fetchClasses();
  }, [currentPage]);

  const formatDate = (dateValue) => {
    if (!dateValue) return "—";

    // Avoid displaying the previous day due to timezone conversion.
    const datePart = String(dateValue).split("T")[0];
    const [year, month, day] = datePart.split("-");

    return new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
    ).toLocaleDateString();
  };

  if (loading) {
    return <p className="all-classes-message">Loading classes...</p>;
  }

  if (error) {
    return <p className="all-classes-error">{error}</p>;
  }

  return (
    <div className="all-classes-container">
      <h2>All Approved Classes</h2>

      {classes.length === 0 ? (
        <p className="all-classes-message">
          There are currently no approved classes in your schools.
        </p>
      ) : (
        <>
          <div className="all-classes-table-wrapper">
            <table className="all-classes-table">
              <thead>
                <tr>
                  <th>Class Name</th>
                  <th>Subject</th>
                  <th>Teacher Name</th>
                  <th>Start Date</th>
                  <th>End Date</th>
                  <th>Quiz Date</th>
                  <th>Capacity</th>
                </tr>
              </thead>

              <tbody>
                {classes.map((classItem) => (
                  <tr key={classItem.class_id}>
                    <td>{classItem.class_name}</td>
                    <td>{classItem.subject_name}</td>
                    <td>{classItem.teacher_name}</td>
                    <td>{formatDate(classItem.start_date)}</td>
                    <td>{formatDate(classItem.end_date)}</td>
                    <td>{formatDate(classItem.quiz_date)}</td>
                    <td>{classItem.capacity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="all-classes-pagination">
            <button
              onClick={() => setCurrentPage((previous) => previous - 1)}
              disabled={currentPage <= 1}
            >
              Previous
            </button>

            <span>
              Page {currentPage} of {totalPages}
            </span>

            <button
              onClick={() => setCurrentPage((previous) => previous + 1)}
              disabled={currentPage >= totalPages}
            >
              Next
            </button>
          </div>
        </>
      )}
    </div>
  );
}
