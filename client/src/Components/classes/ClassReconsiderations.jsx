
import { useEffect, useState } from "react";

export default function ClassReconsiderations() {
  const [classes, setClasses] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalClasses, setTotalClasses] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [denyingClassId, setDenyingClassId] = useState(null);
  const [denialReason, setDenialReason] = useState("");
  const [processingClassId, setProcessingClassId] = useState(null);

  const readResponse = async (response) => {
    const contentType = response.headers.get("content-type") || "";

    if (!contentType.includes("application/json")) {
      throw new Error(
        "The server returned HTML instead of JSON. Check the backend route."
      );
    }

    return response.json();
  };

  const fetchReconsiderations = async (page = currentPage) => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        `/principal/classes/reconsiderations?page=${page}`,
        {
          method: "GET",
          credentials: "include",
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          data.message || "Could not retrieve reconsideration requests."
        );
      }

      setClasses(data.classes || []);
      setTotalClasses(data.totalClasses || 0);
      setCurrentPage(data.currentPage || page);
      setTotalPages(Math.max(data.totalPages || 0, 1));
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReconsiderations(currentPage);
  }, [currentPage]);

  const formatDate = (date) => {
    if (!date) return "—";

    const datePart = String(date).split("T")[0];
    const [year, month, day] = datePart.split("-");

    return `${month}/${day}/${year}`;
  };

  const handleApprove = async (classId) => {
    try {
      setProcessingClassId(classId);
      setError("");
      setMessage("");

      const response = await fetch(
        `/principal/classes/${classId}/reconsideration/approve`,
        {
          method: "PATCH",
          credentials: "include",
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(data.message || "Could not approve the request.");
      }

      setMessage(data.message || "Reconsideration approved.");

      await fetchReconsiderations(currentPage);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setProcessingClassId(null);
    }
  };

  const handleDeny = async (classId) => {
    if (!denialReason.trim()) {
      setError("Please provide a reason for denying this request.");
      return;
    }

    try {
      setProcessingClassId(classId);
      setError("");
      setMessage("");

      const response = await fetch(
        `/principal/classes/${classId}/reconsideration/deny`,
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
        throw new Error(data.message || "Could not deny the request.");
      }

      setMessage(data.message || "Reconsideration denied.");
      setDenyingClassId(null);
      setDenialReason("");

      await fetchReconsiderations(currentPage);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setProcessingClassId(null);
    }
  };

  if (loading) {
    return <p>Loading class reconsideration requests...</p>;
  }

  return (
    <div className="class-reconsiderations-container">
      <h2>Class Reconsideration Requests</h2>

      {error && <p className="error-message">{error}</p>}
      {message && <p className="success-message">{message}</p>}

      <p>Total requests: {totalClasses}</p>

      {classes.length === 0 ? (
        <p>There are no pending class reconsideration requests.</p>
      ) : (
        <>
          <div className="class-reconsiderations-list">
            {classes.map((classItem) => (
              <div
                className="class-reconsideration-card"
                key={classItem.class_id}
              >
                <h3>{classItem.class_name}</h3>

                <p>
                  <strong>Teacher:</strong>{" "}
                  {classItem.teacher_username}
                </p>

                <p>
                  <strong>School:</strong>{" "}
                  {classItem.school_name}
                </p>

                <p>
                  <strong>Subject:</strong>{" "}
                  {classItem.category_name} - {classItem.subject_name}
                </p>

                <p>
                  <strong>Capacity:</strong> {classItem.capacity}
                </p>

                <p>
                  <strong>Number of sessions:</strong>{" "}
                  {classItem.number_of_sessions}
                </p>

                <p>
                  <strong>Start date:</strong>{" "}
                  {formatDate(classItem.start_date)}
                </p>

                <p>
                  <strong>End date:</strong>{" "}
                  {formatDate(classItem.end_date)}
                </p>

                <div className="original-denial">
                  <h4>Original Denial Reason</h4>
                  <p>{classItem.denial_reason || "No reason provided."}</p>
                </div>

                <div className="teacher-reconsideration">
                  <h4>Teacher's Reconsideration Message</h4>
                  <p>
                    {classItem.reconsideration_message ||
                      "No reconsideration message provided."}
                  </p>
                </div>

                <p>
                  <strong>Submitted:</strong>{" "}
                  {formatDate(classItem.reconsidered_at)}
                </p>

                <div className="class-reconsideration-actions">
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
                </div>

                {denyingClassId === classItem.class_id && (
                  <div className="denial-form">
                    <label>
                      Reason for denying reconsideration
                    </label>

                    <textarea
                      value={denialReason}
                      onChange={(e) => setDenialReason(e.target.value)}
                      placeholder="Explain why you are denying this reconsideration..."
                      maxLength={1000}
                      rows={4}
                    />

                    <p>{denialReason.length}/1000 characters</p>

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
              </div>
            ))}
          </div>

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
