
import { useEffect, useState } from "react";

export default function PendingClasses() {
  const [classes, setClasses] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [denyingClassId, setDenyingClassId] = useState(null);
  const [denialReason, setDenialReason] = useState("");
  const [processingClassId, setProcessingClassId] = useState(null);

  // Read the server response safely.
  const readResponse = async (response) => {
    const contentType = response.headers.get("content-type") || "";

    if (!contentType.includes("application/json")) {
      throw new Error(
        "The server returned HTML instead of JSON. Check the backend route."
      );
    }

    return response.json();
  };

  // Fetch pending classes.
  const fetchPendingClasses = async (page = currentPage) => {
    try {
      setLoading(true);
      setError("");
      setMessage("");

      const response = await fetch(
        `/principal/classes/pending?page=${page}`,
        {
          method: "GET",
          credentials: "include",
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(data.error || data.message || "Could not fetch pending classes.");
      }

      setClasses(data.classes || []);
      setCurrentPage(data.currentPage || page);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPendingClasses(currentPage);
  }, [currentPage]);

  // Approve a class.
  const handleApprove = async (classId) => {
    try {
      setProcessingClassId(classId);
      setError("");
      setMessage("");

      const response = await fetch(
        `/principal/classes/${classId}/approve`,
        {
          method: "PATCH",
          credentials: "include",
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(data.error || data.message || "Could not approve this class.");
      }

      setMessage(data.message || "Class approved successfully.");

      // Refresh the current page.
      await fetchPendingClasses(currentPage);
    } catch (err) {
      setError(err.message);
    } finally {
      setProcessingClassId(null);
    }
  };

  // Deny a class.
  const handleDeny = async (classId) => {
    if (!denialReason.trim()) {
      setError("Please provide a reason for denying this class.");
      return;
    }

    try {
      setProcessingClassId(classId);
      setError("");
      setMessage("");

      const response = await fetch(
        `/principal/classes/${classId}/deny`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            denialReason: denialReason.trim(),
          }),
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(data.error || data.message || "Could not deny this class.");
      }

      setMessage(data.message || "Class denied successfully.");
      setDenyingClassId(null);
      setDenialReason("");

      await fetchPendingClasses(currentPage);
    } catch (err) {
      setError(err.message);
    } finally {
      setProcessingClassId(null);
    }
  };

  const formatDate = (date) => {
    if (!date) return "—";

    // Avoid timezone shifts when displaying SQL DATE values.
    const datePart = String(date).split("T")[0];
    const [year, month, day] = datePart.split("-");

    return `${month}/${day}/${year}`;
  };

  if (loading) {
    return <p>Loading pending classes...</p>;
  }

  return (
    <div className="pending-classes-container">
      <h2>Pending Class Applications</h2>

      {error && <p className="error-message">{error}</p>}
      {message && <p className="success-message">{message}</p>}

      {classes.length === 0 ? (
        <p>There are no pending class applications.</p>
      ) : (
        <>
          <div className="pending-classes-table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Teacher</th>
                  <th>School</th>
                  <th>Class Name</th>
                  <th>Subject</th>
                  <th>Capacity</th>
                  <th>Sessions</th>
                  <th>Start Date</th>
                  <th>End Date</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {classes.map((classItem) => (
                  <tr key={classItem.class_id}>
                    <td>{classItem.teacher_username}</td>
                    <td>{classItem.school_name}</td>
                    <td>{classItem.class_name}</td>
                    <td>
                      {classItem.category_name} - {classItem.subject_name}
                    </td>
                    <td>{classItem.capacity}</td>
                    <td>{classItem.number_of_sessions}</td>
                    <td>{formatDate(classItem.start_date)}</td>
                    <td>{formatDate(classItem.end_date)}</td>

                    <td>
                      <button
                        type="button"
                        disabled={processingClassId !== null}
                        onClick={() => handleApprove(classItem.class_id)}
                      >
                        {processingClassId === classItem.class_id
                          ? "Processing..."
                          : "Confirm"}
                      </button>

                      <button
                        type="button"
                        disabled={processingClassId !== null}
                        onClick={() => {
                          setDenyingClassId(classItem.class_id);
                          setDenialReason("");
                          setError("");
                          setMessage("");
                        }}
                      >
                        Deny
                      </button>

                      {denyingClassId === classItem.class_id && (
                        <div className="denial-form">
                          <textarea
                            value={denialReason}
                            onChange={(e) =>
                              setDenialReason(e.target.value)
                            }
                            placeholder="Explain why you are denying this class..."
                            maxLength={1000}
                            rows={4}
                          />

                          <p>
                            {denialReason.length}/1000 characters
                          </p>

                          <button
                            type="button"
                            disabled={processingClassId !== null}
                            onClick={() => handleDeny(classItem.class_id)}
                          >
                            Submit Denial
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setDenyingClassId(null);
                              setDenialReason("");
                              setError("");
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="pagination">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((page) => page - 1)}
            >
              Previous
            </button>

            <span>
              Page {currentPage} of {totalPages}
            </span>

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((page) => page + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </div>
  );
};
