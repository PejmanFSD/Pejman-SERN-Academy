import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./MyClasses.css";

export default function MyClasses() {
  const [classes, setClasses] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalClasses, setTotalClasses] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reconsideringClassId, setReconsideringClassId] = useState(null);
  const [reconsiderationMessage, setReconsiderationMessage] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedClassForZoom, setSelectedClassForZoom] = useState(null);
  const [zoomUrls, setZoomUrls] = useState({});
  const [savingZoomUrls, setSavingZoomUrls] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const navigate = useNavigate();

  useEffect(() => {
    const fetchMyClasses = async () => {
      try {
        setLoading(true);
        setError("");
        const response = await fetch(`/teachers/classes?page=${currentPage}`, {
          method: "GET",
          credentials: "include",
        });
        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
          throw new Error(
            "The server returned HTML instead of JSON. Check the backend route.",
          );
        }
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || "Could not retrieve your classes.");
        }
        setClasses(data.classes || []);
        setTotalClasses(data.totalClasses || 0);
        setTotalPages(Math.max(data.totalPages || 0, 1));
      } catch (err) {
        setError(err.message || "Something went wrong.");
      } finally {
        setLoading(false);
      }
    };
    fetchMyClasses();
  }, [currentPage, refreshKey]);

  const formatDate = (date) => {
    if (!date) return "—";
    // Preserve the calendar date without timezone conversion.
    const datePart = String(date).split("T")[0];
    const [year, month, day] = datePart.split("-");
    return `${month}/${day}/${year}`;
  };

  const getStatusLabel = (status) => {
    switch (status) {
      case "Pending":
        return "Pending";
      case "Approved":
        return "Confirmed";
      case "Denied":
        return "Denied";
      default:
        return status || "Unknown";
    }
  };

  const hasClassFinished = (quizDate) => {
    if (!quizDate) return false;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [year, month, day] = String(quizDate)
      .split("T")[0]
      .split("-")
      .map(Number);

    const finalQuizDate = new Date(year, month - 1, day);
    finalQuizDate.setHours(0, 0, 0, 0);

    return today > finalQuizDate;
  };

  const hasAllZoomUrls = (sessions, expectedSessionCount) => {
    if (
      !Array.isArray(sessions) ||
      sessions.length === 0 ||
      sessions.length !== Number(expectedSessionCount)
    ) {
      return false;
    }

    return sessions.every(
      (session) =>
        typeof session.zoom_url === "string" && session.zoom_url.trim() !== "",
    );
  };

  const handleOpenZoomForm = (classItem) => {
    // Preserve any Zoom URLs that have already been assigned.
    const initialUrls = {};

    classItem.sessions.forEach((session) => {
      initialUrls[session.session_id] = session.zoom_url || "";
    });

    setZoomUrls(initialUrls);
    setSelectedClassForZoom(classItem);
    setError("");
    setSuccessMessage("");
  };

  const handleZoomUrlChange = (sessionId, value) => {
    setZoomUrls((previous) => ({
      ...previous,
      [sessionId]: value,
    }));
  };

  const handleCloseZoomForm = () => {
    setSelectedClassForZoom(null);
    setZoomUrls({});
    setError("");
  };

  const handleSaveZoomUrls = async (e) => {
    e.preventDefault();

    if (!selectedClassForZoom) {
      return;
    }

    const sessions = selectedClassForZoom.sessions.map((session) => ({
      sessionId: session.session_id,
      zoomUrl: (zoomUrls[session.session_id] || "").trim(),
    }));

    if (sessions.some((session) => !session.zoomUrl)) {
      setError("Please enter a Zoom URL for every session.");
      return;
    }

    try {
      setSavingZoomUrls(true);
      setError("");
      setSuccessMessage("");

      const response = await fetch(
        `/teachers/classes/${selectedClassForZoom.class_id}/zoom-urls`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ sessions }),
        },
      );

      const contentType = response.headers.get("content-type") || "";

      if (!contentType.includes("application/json")) {
        throw new Error(
          "The server returned HTML instead of JSON. Check the backend route.",
        );
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not save the Zoom links.");
      }

      // Update the displayed class immediately.
      setClasses((previousClasses) =>
        previousClasses.map((classItem) =>
          classItem.class_id === selectedClassForZoom.class_id
            ? {
                ...classItem,
                sessions: classItem.sessions.map((session) => ({
                  ...session,
                  zoom_url:
                    sessions.find(
                      (item) => item.sessionId === session.session_id,
                    )?.zoomUrl || session.zoom_url,
                })),
              }
            : classItem,
        ),
      );

      setSelectedClassForZoom(null);
      setZoomUrls({});
      setSuccessMessage(data.message || "Zoom links saved successfully.");
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setSavingZoomUrls(false);
    }
  };

  const handleReconsideration = async (classId) => {
    if (!reconsiderationMessage.trim()) {
      setError("Please provide a reconsideration message.");
      return;
    }

    try {
      setError("");

      const response = await fetch(`/teachers/classes/${classId}/reconsider`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reconsiderationMessage: reconsiderationMessage.trim(),
        }),
      });

      const contentType = response.headers.get("content-type") || "";

      if (!contentType.includes("application/json")) {
        throw new Error(
          "The server returned HTML instead of JSON. Check the backend route.",
        );
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Could not submit the reconsideration request.",
        );
      }

      setReconsideringClassId(null);
      setReconsiderationMessage("");

      // Reload the teacher's classes.
      setRefreshKey((previous) => previous + 1);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    }
  };

  if (loading) {
    return <p>Loading your classes...</p>;
  }

  return (
    <div className="my-classes-container">
      <h2>My Classes</h2>
      {successMessage && <p className="success-message">{successMessage}</p>}
      {error && <p className="error-message">{error}</p>}
      {!error && (
        <>
          <p>Total classes: {totalClasses}</p>
          {classes.length === 0 ? (
            <p>You haven't created any classes yet.</p>
          ) : (
            <div className="my-classes-table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Class Name</th>
                    <th>Subject</th>
                    <th>School Name</th>
                    <th>Start Date</th>
                    <th>End Date</th>
                    <th>Number of Sessions</th>
                    <th>Status</th>
                    <th>Capacity</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {classes.map((classItem) => (
                    <tr key={classItem.class_id}>
                      <td>{classItem.class_name}</td>
                      <td>
                        {classItem.category_name} - {classItem.subject_name}
                      </td>
                      <td>{classItem.school_name}</td>
                      <td>{formatDate(classItem.start_date)}</td>
                      <td>{formatDate(classItem.end_date)}</td>
                      <td>{classItem.number_of_sessions}</td>
                      <td>
                        <span
                          className={`class-status ${classItem.status?.toLowerCase()}`}
                        >
                          {getStatusLabel(classItem.status)}
                        </span>
                        {classItem.status === "Denied" && (
                          <div className="reconsideration-section">
                            {reconsideringClassId !== classItem.class_id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setReconsideringClassId(classItem.class_id);
                                  setReconsiderationMessage("");
                                  setError("");
                                }}
                              >
                                Reconsider
                              </button>
                            ) : (
                              <div className="reconsideration-form">
                                <label>Reconsideration Message</label>

                                <textarea
                                  value={reconsiderationMessage}
                                  onChange={(e) =>
                                    setReconsiderationMessage(e.target.value)
                                  }
                                  placeholder="Explain why you would like the Principal to reconsider this class..."
                                  maxLength={1000}
                                  rows={4}
                                />

                                <p>
                                  {reconsiderationMessage.length}/1000
                                  characters
                                </p>

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleReconsideration(classItem.class_id)
                                  }
                                >
                                  Submit Request
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setReconsideringClassId(null);
                                    setReconsiderationMessage("");
                                    setError("");
                                  }}
                                >
                                  Cancel
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td>{classItem.capacity}</td>
                      <td>
                        {classItem.status !== "Approved" ? (
                          <span>—</span>
                        ) : hasClassFinished(classItem.quiz_date) ? (
                          <span className="class-status finished">
                            Finished
                          </span>
                        ) : !hasAllZoomUrls(classItem.sessions) ? (
                          <button
                            type="button"
                            onClick={() => handleOpenZoomForm(classItem)}
                          >
                            Set Up Zoom Links
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/teacher/classes/${classItem.class_id}/details`,
                              )
                            }
                          >
                            Class Details
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {selectedClassForZoom && (
            <div className="zoom-setup-container">
              <h3>Set Up Zoom Links - {selectedClassForZoom.class_name}</h3>

              <p>Enter the Zoom URL for each session of this class.</p>

              <form onSubmit={handleSaveZoomUrls}>
                {selectedClassForZoom.sessions.map((session) => (
                  <div className="zoom-session-input" key={session.session_id}>
                    <label>Session {session.session_number}</label>

                    <input
                      type="url"
                      placeholder="Enter the session's Zoom URL"
                      value={zoomUrls[session.session_id] || ""}
                      onChange={(e) =>
                        handleZoomUrlChange(session.session_id, e.target.value)
                      }
                      maxLength={2048}
                      required
                    />
                  </div>
                ))}

                <div className="zoom-form-actions">
                  <button type="submit" disabled={savingZoomUrls}>
                    {savingZoomUrls ? "Saving..." : "Save Zoom Links"}
                  </button>

                  <button
                    type="button"
                    onClick={handleCloseZoomForm}
                    disabled={savingZoomUrls}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}
          {totalClasses > 0 && (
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
          )}
        </>
      )}
    </div>
  );
}
