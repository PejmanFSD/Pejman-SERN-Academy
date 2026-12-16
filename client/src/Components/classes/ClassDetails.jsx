import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

export default function ClassDetails() {
  const { classId } = useParams();
  const navigate = useNavigate();

  const [classInfo, setClassInfo] = useState(null);
  const [sessions, setSessions] = useState([]);

  const [assigning, setAssigning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  // 1. FETCH CLASS DETAILS AND EXISTING SESSIONS
  useEffect(() => {
    const fetchClassDetails = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`/teachers/classes/${classId}/details`, {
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
          throw new Error(data.message || "Could not retrieve class details.");
        }

        setClassInfo(data.class);
        setSessions(data.sessions || []);
      } catch (err) {
        setError(err.message || "Something went wrong.");
      } finally {
        setLoading(false);
      }
    };

    fetchClassDetails();
  }, [classId]);
  // 2. FORMAT DATE FOR DISPLAY
  const formatDate = (date) => {
    if (!date) return "—";

    const datePart = String(date).split("T")[0];
    const [year, month, day] = datePart.split("-");

    return `${month}/${day}/${year}`;
  };
  // 3. GENERATE SESSION ROWS
  const handleStartAssignment = () => {
    if (!classInfo || classInfo.status !== "Approved") {
      setError("Only approved classes can have sessions assigned.");
      return;
    }

    const generatedSessions = Array.from(
      { length: classInfo.number_of_sessions },
      (_, index) => ({
        sessionNumber: index + 1,
        sessionDate: "",
        startTime: "",
        endTime: "",
      }),
    );

    setSessions(generatedSessions);
    setAssigning(true);
    setError("");
    setSuccess("");
  };
  // 4. UPDATE A SESSION FIELD
  const handleSessionChange = (index, field, value) => {
    setSessions((previousSessions) =>
      previousSessions.map((session, i) =>
        i === index
          ? {
              ...session,
              [field]: value,
            }
          : session,
      ),
    );
  };
  const formatTime = (time) => {
    if (!time) return "";

    // SQL TIME returned as a JavaScript Date object.
    if (time instanceof Date) {
      return `${String(time.getUTCHours()).padStart(2, "0")}:${String(
        time.getUTCMinutes(),
      ).padStart(2, "0")}`;
    }

    // SQL TIME returned as a string.
    const value = String(time);

    // Handles values such as:
    // 09:30:00
    // 09:30:00.0000000
    // 1970-01-01T09:30:00.000Z
    const match = value.match(/(?:T|^)(\d{2}):(\d{2})/);

    return match ? `${match[1]}:${match[2]}` : "";
  };
  // 5. CALCULATE SESSION DURATION
  const getDuration = (startTime, endTime) => {
    if (!startTime || !endTime) return null;

    const [startHour, startMinute] = startTime.split(":").map(Number);
    const [endHour, endMinute] = endTime.split(":").map(Number);

    const start = startHour * 60 + startMinute;
    const end = endHour * 60 + endMinute;

    const difference = end - start;

    if (difference <= 0) return null;

    const hours = Math.floor(difference / 60);
    const minutes = difference % 60;

    return {
      totalMinutes: difference,
      label: [
        hours > 0 ? `${hours} hour${hours !== 1 ? "s" : ""}` : "",
        minutes > 0 ? `${minutes} minute${minutes !== 1 ? "s" : ""}` : "",
      ]
        .filter(Boolean)
        .join(" "),
    };
  };
  // 6. VALIDATE ALL SESSIONS
  const validation = useMemo(() => {
    if (!classInfo || !assigning) {
      return {
        valid: false,
        errors: [],
      };
    }

    const errors = [];

    if (sessions.length !== classInfo.number_of_sessions) {
      errors.push("The number of sessions is incorrect.");
    }

    const toDateString = (value) => {
      if (value instanceof Date) {
        return value.toISOString().slice(0, 10);
      }

      return String(value).slice(0, 10);
    };

    const classStart = toDateString(classInfo.start_date);
    const classEnd = toDateString(classInfo.end_date);

    let previousDate = null;

    sessions.forEach((session, index) => {
      const number = index + 1;

      if (!session.sessionDate) {
        errors.push(`Please select a date for Session ${number}.`);
      } else {
        const selectedDate = new Date(`${session.sessionDate}T00:00:00Z`);

        const validDate =
          /^\d{4}-\d{2}-\d{2}$/.test(session.sessionDate) &&
          !Number.isNaN(selectedDate.getTime()) &&
          selectedDate.toISOString().slice(0, 10) === session.sessionDate;

        if (!validDate) {
          errors.push(`Session ${number} has an invalid date.`);
        } else {
          if (
            session.sessionDate < classStart ||
            session.sessionDate > classEnd
          ) {
            errors.push(
              `Session ${number} must be within the class date range.`,
            );
          }

          if (previousDate !== null && session.sessionDate <= previousDate) {
            errors.push(
              `Session ${number} must take place after Session ${number - 1}.`,
            );
          }

          previousDate = session.sessionDate;
        }
      }

      if (!session.startTime || !session.endTime) {
        errors.push(`Please complete the times for Session ${number}.`);
      } else {
        const duration = getDuration(session.startTime, session.endTime);

        if (!duration || duration.totalMinutes < 60) {
          errors.push(`Session ${number} must last at least one hour.`);
        }
      }
    });

    return {
      valid: errors.length === 0,
      errors,
    };
  }, [sessions, classInfo, assigning]);
  // 7. SUBMIT ALL SESSIONS
  const handleSubmit = async () => {
    if (!validation.valid) {
      setError(
        validation.errors[0] ||
          "Please correct the session details before submitting.",
      );
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");

      const response = await fetch(`/teachers/classes/${classId}/sessions`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sessions: sessions.map((session, index) => ({
            sessionNumber: index + 1,
            sessionDate: session.sessionDate,
            startTime: session.startTime,
            endTime: session.endTime,
          })),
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
        throw new Error(data.message || "Could not assign class sessions.");
      }

      setSuccess("All sessions have been assigned successfully!");

      // Retrieve the saved sessions from the database.
      setAssigning(false);

      const detailsResponse = await fetch(
        `/teachers/classes/${classId}/details`,
        {
          method: "GET",
          credentials: "include",
        },
      );

      const detailsData = await detailsResponse.json();

      if (!detailsResponse.ok) {
        throw new Error(
          detailsData.message ||
            "Sessions were saved, but could not be reloaded.",
        );
      }

      setClassInfo(detailsData.class);
      setSessions(detailsData.sessions || []);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };
  // 8. LOADING AND ERROR STATES
  if (loading) {
    return <p>Loading class details...</p>;
  }

  if (error && !classInfo) {
    return (
      <div className="class-details-container">
        <p className="error-message">{error}</p>
        <button type="button" onClick={() => navigate("/teacher/classes")}>
          Back to My Classes
        </button>
      </div>
    );
  }

  if (!classInfo) {
    return <p>Class not found.</p>;
  }
  // 9. RENDER THE PAGE
  return (
    <div className="class-details-container">
      <h2>Class Details</h2>

      <button type="button" onClick={() => navigate("/teacher/classes")}>
        Back to My Classes
      </button>

      {error && <p className="error-message">{error}</p>}

      {success && <p className="success-message">{success}</p>}

      {/* CLASS INFORMATION */}

      <div className="class-information">
        <h3>{classInfo.class_name}</h3>

        <p>
          <strong>School:</strong> {classInfo.school_name}
        </p>

        <p>
          <strong>Subject:</strong> {classInfo.category_name} -{" "}
          {classInfo.subject_name}
        </p>

        <p>
          <strong>Capacity:</strong> {classInfo.capacity} students
        </p>

        <p>
          <strong>Number of sessions:</strong> {classInfo.number_of_sessions}
        </p>

        <p>
          <strong>Start date:</strong> {formatDate(classInfo.start_date)}
        </p>

        <p>
          <strong>End date:</strong> {formatDate(classInfo.end_date)}
        </p>

        <p>
          <strong>Status:</strong> {classInfo.status}
        </p>
      </div>

      <hr />

      {/* EXISTING SESSIONS */}

      {sessions.length > 0 && !assigning ? (
        <div className="assigned-sessions">
          <h3>Assigned Sessions</h3>

          <div className="sessions-table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Date</th>
                  <th>Start Time</th>
                  <th>End Time</th>
                  <th>Duration</th>
                </tr>
              </thead>

              <tbody>
                {sessions.map((session) => {
                  const start = formatTime(session.start_time);
                  const end = formatTime(session.end_time);

                  const duration = getDuration(start, end);

                  return (
                    <tr key={session.session_id}>
                      <td>{session.session_number}</td>
                      <td>{formatDate(session.session_date)}</td>
                      <td>{start}</td>
                      <td>{end}</td>
                      <td>{duration?.label || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* START SESSION ASSIGNMENT */}

      {sessions.length === 0 && !assigning && (
        <div className="no-sessions">
          <p>No sessions have been assigned to this class yet.</p>

          {classInfo.status === "Approved" ? (
            <button type="button" onClick={handleStartAssignment}>
              Assigning the sessions
            </button>
          ) : (
            <p>
              You can assign sessions after the Principal approves this class.
            </p>
          )}
        </div>
      )}

      {/* SESSION ASSIGNMENT FORM */}

      {assigning && (
        <div className="session-assignment">
          <h3>Assign Class Sessions</h3>

          <p>
            Please complete all {classInfo.number_of_sessions} sessions. Every
            session must be at least one hour long.
          </p>

          <div className="sessions-table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Date</th>
                  <th>Start Time</th>
                  <th>End Time</th>
                  <th>Duration</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {sessions.map((session, index) => {
                  const duration = getDuration(
                    session.startTime,
                    session.endTime,
                  );

                  return (
                    <tr key={session.sessionNumber}>
                      <td>{session.sessionNumber}</td>

                      <td>
                        <input
                          type="date"
                          value={session.sessionDate}
                          min={formatDateForInput(classInfo.start_date)}
                          max={formatDateForInput(classInfo.end_date)}
                          onChange={(e) =>
                            handleSessionChange(
                              index,
                              "sessionDate",
                              e.target.value,
                            )
                          }
                        />
                      </td>

                      <td>
                        <input
                          type="time"
                          value={session.startTime}
                          onChange={(e) =>
                            handleSessionChange(
                              index,
                              "startTime",
                              e.target.value,
                            )
                          }
                        />
                      </td>

                      <td>
                        <input
                          type="time"
                          value={session.endTime}
                          onChange={(e) =>
                            handleSessionChange(
                              index,
                              "endTime",
                              e.target.value,
                            )
                          }
                        />
                      </td>

                      <td>
                        {duration ? duration.label : "—"}
                        {duration && duration.totalMinutes < 60 && (
                          <span className="error-message">
                            {" "}
                            (Minimum 1 hour)
                          </span>
                        )}
                      </td>

                      <td>
                        <button
                          type="button"
                          disabled
                          title="Editing will be implemented later."
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          disabled
                          title="Deleting will be implemented later."
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {validation.errors.length > 0 && (
            <div className="validation-errors">
              <ul>
                {validation.errors.map((message, index) => (
                  <li key={index}>{message}</li>
                ))}
              </ul>
            </div>
          )}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={!validation.valid || submitting}
          >
            {submitting ? "Submitting..." : "Submit Sessions"}
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setAssigning(false);
              setSessions([]);
              setError("");
            }}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
// Convert SQL date values to YYYY-MM-DD for date inputs.
function formatDateForInput(date) {
  if (!date) return "";

  if (date instanceof Date) {
    return date.toISOString().slice(0, 10);
  }

  return String(date).split("T")[0];
}
