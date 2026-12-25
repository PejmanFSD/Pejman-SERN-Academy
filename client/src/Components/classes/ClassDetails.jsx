import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

export default function ClassDetails() {
  const { classId } = useParams();
  const navigate = useNavigate();

  const [classInfo, setClassInfo] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [finalQuiz, setFinalQuiz] = useState({
    finalQuizDate: "",
    finalQuizStartTime: "",
    finalQuizEndTime: "",
  });
  const getSavedFinalQuizDateLimits = () => {
    if (!sessions || sessions.length === 0) {
      return {
        min: "",
        max: "",
      };
    }

    // Find the last session.
    const orderedSessions = [...sessions].sort(
      (a, b) =>
        (a.session_number ?? a.sessionNumber) -
        (b.session_number ?? b.sessionNumber),
    );

    const lastSession = orderedSessions[orderedSessions.length - 1];

    // Convert the last session date into YYYY-MM-DD.
    const lastSessionDate = formatDateForInput(
      lastSession.session_date ?? lastSession.sessionDate,
    );

    if (!lastSessionDate) {
      return {
        min: "",
        max: "",
      };
    }

    const lastDate = new Date(`${lastSessionDate}T00:00:00Z`);

    // Minimum: one day after the last session.
    const minDate = new Date(lastDate);
    minDate.setUTCDate(minDate.getUTCDate() + 1);

    // Maximum: seven days after the last session.
    const maxDate = new Date(lastDate);
    maxDate.setUTCDate(maxDate.getUTCDate() + 7);

    return {
      min: minDate.toISOString().slice(0, 10),
      max: maxDate.toISOString().slice(0, 10),
    };
  };
  const [assigning, setAssigning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editingSessionId, setEditingSessionId] = useState(null);

  const [editForm, setEditForm] = useState({
    sessionDate: "",
    startTime: "",
    endTime: "",
  });

  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingSession, setDeletingSession] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [isEditingFinalQuizDateAndTime, setIsEditingFinalQuizDateAndTime] =
    useState(false);
  const [editedFinalQuiz, setEditedFinalQuiz] = useState({
    finalQuizDate: "",
    finalQuizStartTime: "",
    finalQuizEndTime: "",
  });

  const [isSubmittingFinalQuizEdit, setIsSubmittingFinalQuizEdit] =
    useState(false);
  // FETCH CLASS DETAILS AND EXISTING SESSIONS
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

        const savedSessions = data.sessions || [];

        if (savedSessions.length > 0) {
          const savedSessions = data.sessions || [];

          setSessions(savedSessions);

          const allSessionsAreUnscheduled =
            savedSessions.length === data.class.number_of_sessions &&
            savedSessions.every(
              (session) =>
                !session.session_date &&
                !session.start_time &&
                !session.end_time,
            );

          setAssigning(allSessionsAreUnscheduled);

          const lastSession = savedSessions[savedSessions.length - 1];

          setFinalQuiz({
            finalQuizDate: formatDateForInput(lastSession?.final_quiz_date),
            finalQuizStartTime: formatTime(lastSession?.final_quiz_start_time),
            finalQuizEndTime: formatTime(lastSession?.final_quiz_end_time),
          });
          setAssigning(false);
        } else if (data.class.status === "Approved") {
          // First visit: generate empty rows so the teacher can enter
          // the date, start time, and end time for every session.
          const emptySessions = Array.from(
            { length: data.class.number_of_sessions },
            (_, index) => ({
              sessionNumber: index + 1,
              sessionDate: "",
              startTime: "",
              endTime: "",
            }),
          );

          setSessions(emptySessions);
          setAssigning(true);
        } else {
          // The Principal has not approved the class yet.
          setSessions([]);
          setAssigning(false);
        }
      } catch (err) {
        setError(err.message || "Something went wrong.");
      } finally {
        setLoading(false);
      }
    };

    fetchClassDetails();
  }, [classId]);
  // FORMAT DATE FOR DISPLAY
  const formatDate = (date) => {
    if (!date) return "—";

    const datePart = String(date).split("T")[0];
    const [year, month, day] = datePart.split("-");

    return `${month}/${day}/${year}`;
  };
  // GENERATE SESSION ROWS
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
  // UPDATE A SESSION FIELD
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
    const match = value.match(/(?:T|^)(\d{2}):(\d{2})/);

    return match ? `${match[1]}:${match[2]}` : "";
  };
  // CALCULATE SESSION DURATION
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
  // VALIDATE ALL SESSIONS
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

    // Validate final quiz information.
    if (
      !finalQuiz.finalQuizDate ||
      !finalQuiz.finalQuizStartTime ||
      !finalQuiz.finalQuizEndTime
    ) {
      errors.push("Please complete all final quiz details.");
    } else {
      const quizDate = new Date(`${finalQuiz.finalQuizDate}T00:00:00Z`);

      const lastSessionDate = sessions[sessions.length - 1]?.sessionDate;

      if (
        !lastSessionDate ||
        Number.isNaN(quizDate.getTime()) ||
        quizDate.toISOString().slice(0, 10) !== finalQuiz.finalQuizDate
      ) {
        errors.push("Please select a valid final quiz date.");
      } else {
        const lastDate = new Date(`${lastSessionDate}T00:00:00Z`);

        const daysDifference = (quizDate - lastDate) / (1000 * 60 * 60 * 24);

        if (daysDifference < 1 || daysDifference > 7) {
          errors.push(
            "The final quiz must take place between 1 and 7 days after the last session.",
          );
        }
      }

      const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

      if (
        !timeRegex.test(finalQuiz.finalQuizStartTime) ||
        !timeRegex.test(finalQuiz.finalQuizEndTime)
      ) {
        errors.push("Please provide valid final quiz times.");
      } else {
        const start = getDuration(
          finalQuiz.finalQuizStartTime,
          finalQuiz.finalQuizEndTime,
        );

        if (!start) {
          errors.push(
            "The final quiz end time must be later than its start time.",
          );
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }, [sessions, classInfo, assigning, finalQuiz]);
  // SUBMIT ALL SESSIONS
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

          finalQuiz,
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

  const getFinalQuizDateLimits = () => {
    if (sessions.length === 0) {
      return { min: "", max: "" };
    }

    const orderedSessions = [...sessions].sort(
      (a, b) =>
        (a.sessionNumber ?? a.session_number) -
        (b.sessionNumber ?? b.session_number),
    );

    const lastSession = orderedSessions[orderedSessions.length - 1];

    if (!lastSession.sessionDate) {
      return { min: "", max: "" };
    }

    const lastDate = new Date(`${lastSession.sessionDate}T00:00:00Z`);

    const minDate = new Date(lastDate);
    minDate.setUTCDate(minDate.getUTCDate() + 1);

    const maxDate = new Date(lastDate);
    maxDate.setUTCDate(maxDate.getUTCDate() + 7);

    return {
      min: minDate.toISOString().slice(0, 10),
      max: maxDate.toISOString().slice(0, 10),
    };
  };
  // START EDITING A SESSION
  const handleStartEdit = (session) => {
    setEditingSessionId(session.session_id);

    setEditForm({
      sessionDate: formatDateForInput(session.session_date),
      startTime: formatTime(session.start_time),
      endTime: formatTime(session.end_time),
    });

    setError("");
    setSuccess("");
  };
  // UPDATE THE EDIT FORM
  const handleEditChange = (field, value) => {
    setEditForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };
  // SAVE THE EDITED SESSION
  const handleSaveEdit = async (session) => {
    const { sessionDate, startTime, endTime } = editForm;

    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (
      !dateRegex.test(sessionDate) ||
      !timeRegex.test(startTime) ||
      !timeRegex.test(endTime)
    ) {
      setError("Please enter a valid date and time.");
      return;
    }

    const selectedDate = new Date(`${sessionDate}T00:00:00Z`);

    if (
      Number.isNaN(selectedDate.getTime()) ||
      selectedDate.toISOString().slice(0, 10) !== sessionDate
    ) {
      setError("Please select a valid calendar date.");
      return;
    }

    const classStart = formatDateForInput(classInfo.start_date);
    const classEnd = formatDateForInput(classInfo.end_date);

    if (sessionDate < classStart || sessionDate > classEnd) {
      setError("The session date must be within the class date range.");
      return;
    }

    const duration = getDuration(startTime, endTime);

    if (!duration || duration.totalMinutes < 60) {
      setError("A session must last at least one hour.");
      return;
    }
    // Check that the edited date stays between its neighboring sessions.
    const orderedSessions = [...sessions].sort(
      (a, b) => a.session_number - b.session_number,
    );

    const currentIndex = orderedSessions.findIndex(
      (item) => item.session_id === session.session_id,
    );

    const previousSession =
      currentIndex > 0 ? orderedSessions[currentIndex - 1] : null;

    const nextSession =
      currentIndex < orderedSessions.length - 1
        ? orderedSessions[currentIndex + 1]
        : null;

    if (
      previousSession &&
      sessionDate <= formatDateForInput(previousSession.session_date)
    ) {
      setError("The date must be later than the previous session.");
      return;
    }

    if (
      nextSession &&
      sessionDate >= formatDateForInput(nextSession.session_date)
    ) {
      setError("The date must be earlier than the next session.");
      return;
    }

    try {
      setSavingEdit(true);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/teachers/classes/${classId}/sessions/${session.session_id}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sessionDate,
            startTime,
            endTime,
          }),
        },
      );

      const contentType = response.headers.get("content-type") || "";

      if (!contentType.includes("application/json")) {
        throw new Error("The server returned HTML instead of JSON.");
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not update the session.");
      }

      setClassInfo(data.class);
      setSessions(data.sessions || []);
      setEditingSessionId(null);

      setSuccess("The session has been updated successfully.");
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setSavingEdit(false);
    }
  };
  // CANCEL EDITING
  const handleCancelEdit = () => {
    setEditingSessionId(null);

    setEditForm({
      sessionDate: "",
      startTime: "",
      endTime: "",
    });

    setError("");
  };
  // OPEN THE DELETE CONFIRMATION DIALOG
  const handleDeleteClick = (session) => {
    setDeletingSession({
      sessionNumber: assigning ? session.sessionNumber : session.session_number,
    });

    setError("");
    setSuccess("");
  };
  // CONFIRM AND DELETE THE SESSION
  const handleConfirmDelete = async () => {
    if (!deletingSession) return;

    try {
      setDeleting(true);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/teachers/classes/${classId}/sessions/${deletingSession.sessionNumber}`,
        {
          method: "DELETE",
          credentials: "include",
        },
      );

      const contentType = response.headers.get("content-type") || "";

      if (!contentType.includes("application/json")) {
        throw new Error("The server returned HTML instead of JSON.");
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not delete the session.");
      }

      setClassInfo(data.class);

      if (assigning) {
        // Before scheduling: recreate the remaining empty planned rows.
        const plannedSessions = Array.from(
          { length: data.class.number_of_sessions },
          (_, index) => ({
            sessionNumber: index + 1,
            sessionDate: "",
            startTime: "",
            endTime: "",
          }),
        );

        setSessions(plannedSessions);
      } else {
        // After scheduling: use the remaining saved database rows.
        setSessions(data.sessions || []);
      }

      setEditingSessionId(null);
      setDeletingSession(null);

      setSuccess("The session has been deleted successfully.");
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setDeleting(false);
    }
  };

  const handleEditFinalQuiz = () => {
    setEditedFinalQuiz({
      finalQuizDate: finalQuiz.finalQuizDate,
      finalQuizStartTime: finalQuiz.finalQuizStartTime,
      finalQuizEndTime: finalQuiz.finalQuizEndTime,
    });

    setIsEditingFinalQuizDateAndTime(true);
    setError("");
    setSuccess("");
  };

  const handleEditedFinalQuizChange = (field, value) => {
    setEditedFinalQuiz((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const handleSubmitFinalQuizEdit = async (e) => {
    e.preventDefault();

    const { finalQuizDate, finalQuizStartTime, finalQuizEndTime } =
      editedFinalQuiz;

    // 1. Check that all fields are completed.
    if (!finalQuizDate || !finalQuizStartTime || !finalQuizEndTime) {
      setError("Please complete all final quiz details.");
      return;
    }

    // 2. Validate the date (1–7 days after last session).
    const limits = getSavedFinalQuizDateLimits();

    if (finalQuizDate < limits.min || finalQuizDate > limits.max) {
      setError(
        "The final quiz must take place between 1 and 7 days after the last session.",
      );
      return;
    }

    // 3. Validate the time.
    if (finalQuizEndTime <= finalQuizStartTime) {
      setError("The end time must be later than the start time.");
      return;
    }

    try {
      setIsSubmittingFinalQuizEdit(true);
      setError("");
      setSuccess("");

      const response = await fetch(`/teachers/classes/${classId}/final-quiz`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(editedFinalQuiz),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not update the final quiz.");
      }

      // 4. Update the saved final quiz information.
      // Update the finalQuiz state.
      setFinalQuiz({
        finalQuizDate: editedFinalQuiz.finalQuizDate,
        finalQuizStartTime: editedFinalQuiz.finalQuizStartTime,
        finalQuizEndTime: editedFinalQuiz.finalQuizEndTime,
      });

      // Update the sessions state as well.
      setSessions((previousSessions) =>
        previousSessions.map((session, index) =>
          index === previousSessions.length - 1
            ? {
                ...session,
                final_quiz_date: editedFinalQuiz.finalQuizDate,
                final_quiz_start_time: editedFinalQuiz.finalQuizStartTime,
                final_quiz_end_time: editedFinalQuiz.finalQuizEndTime,
              }
            : session,
        ),
      );

      // Close the edit form.
      setIsEditingFinalQuizDateAndTime(false);

      setSuccess("Final quiz information updated successfully!");

      // 5. Close the edit form.
      setIsEditingFinalQuizDateAndTime(false);

      setSuccess("Final quiz information updated successfully!");
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setIsSubmittingFinalQuizEdit(false);
    }
  };

  // CANCEL DELETION
  const handleCancelDelete = () => {
    if (deleting) return;

    setDeletingSession(null);
  };
  // LOADING AND ERROR STATES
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

      {sessions.length > 0 &&
      sessions.length === classInfo.number_of_sessions &&
      !assigning ? (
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
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {sessions.map((session) => {
                  const start = formatTime(session.start_time);
                  const end = formatTime(session.end_time);
                  const duration = getDuration(start, end);

                  const isEditing = editingSessionId === session.session_id;

                  return (
                    <tr key={session.session_id}>
                      {/* SESSION NUMBER */}
                      <td>{session.session_number}</td>

                      {/* DATE */}
                      <td>
                        {isEditing ? (
                          <input
                            type="date"
                            value={editForm.sessionDate}
                            min={formatDateForInput(classInfo.start_date)}
                            max={formatDateForInput(classInfo.end_date)}
                            onChange={(e) =>
                              handleEditChange("sessionDate", e.target.value)
                            }
                          />
                        ) : (
                          formatDate(session.session_date)
                        )}
                      </td>

                      {/* START TIME */}
                      <td>
                        {isEditing ? (
                          <input
                            type="time"
                            value={editForm.startTime}
                            onChange={(e) =>
                              handleEditChange("startTime", e.target.value)
                            }
                          />
                        ) : (
                          start
                        )}
                      </td>

                      {/* END TIME */}
                      <td>
                        {isEditing ? (
                          <input
                            type="time"
                            value={editForm.endTime}
                            onChange={(e) =>
                              handleEditChange("endTime", e.target.value)
                            }
                          />
                        ) : (
                          end
                        )}
                      </td>

                      {/* DURATION */}
                      <td>
                        {isEditing
                          ? getDuration(editForm.startTime, editForm.endTime)
                              ?.label || "—"
                          : duration?.label || "—"}
                      </td>

                      {/* ACTION */}
                      <td>
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(session)}
                              disabled={savingEdit}
                            >
                              {savingEdit ? "Saving..." : "Save"}
                            </button>

                            <button
                              type="button"
                              onClick={handleCancelEdit}
                              disabled={savingEdit}
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(session)}
                              disabled={editingSessionId !== null || deleting}
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteClick(session)}
                              disabled={editingSessionId !== null || deleting}
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* FINAL QUIZ DETAILS */}
          {sessions.length > 0 && (
            <div className="final-quiz-details">
              <h3>Final Quiz Information</h3>

              <p>
                <strong>Date:</strong>{" "}
                {formatDate(sessions[sessions.length - 1].final_quiz_date)}
              </p>

              <p>
                <strong>Start time:</strong>{" "}
                {formatTime(
                  sessions[sessions.length - 1].final_quiz_start_time,
                )}
              </p>

              <p>
                <strong>End time:</strong>{" "}
                {formatTime(sessions[sessions.length - 1].final_quiz_end_time)}
              </p>
            </div>
          )}

          {/* FINAL QUIZ ACTIONS */}

          {finalQuiz.finalQuizDate &&
            finalQuiz.finalQuizStartTime &&
            finalQuiz.finalQuizEndTime &&
            !isEditingFinalQuizDateAndTime && (
              <div className="final-quiz-actions">
                <button type="button" onClick={handleEditFinalQuiz}>
                  Edit final quiz date and time
                </button>

                <button
                  type="button"
                  onClick={() =>
                    navigate(`/teacher/classes/${classId}/final-quiz`)
                  }
                >
                  Create the final quiz
                </button>
              </div>
            )}

          {/* EDIT FINAL QUIZ FORM */}

          {isEditingFinalQuizDateAndTime && (
            <form onSubmit={handleSubmitFinalQuizEdit}>
              <div>
                <label htmlFor="editedFinalQuizDate">Final Quiz Date</label>

                <input
                  id="editedFinalQuizDate"
                  type="date"
                  min={getSavedFinalQuizDateLimits().min}
                  max={getSavedFinalQuizDateLimits().max}
                  value={editedFinalQuiz.finalQuizDate}
                  onChange={(e) =>
                    handleEditedFinalQuizChange("finalQuizDate", e.target.value)
                  }
                  required
                />
              </div>

              <div>
                <label htmlFor="editedFinalQuizStartTime">Start Time</label>

                <input
                  id="editedFinalQuizStartTime"
                  type="time"
                  value={editedFinalQuiz.finalQuizStartTime}
                  onChange={(e) =>
                    handleEditedFinalQuizChange(
                      "finalQuizStartTime",
                      e.target.value,
                    )
                  }
                  required
                />
              </div>

              <div>
                <label htmlFor="editedFinalQuizEndTime">End Time</label>

                <input
                  id="editedFinalQuizEndTime"
                  type="time"
                  min={editedFinalQuiz.finalQuizStartTime || undefined}
                  value={editedFinalQuiz.finalQuizEndTime}
                  onChange={(e) =>
                    handleEditedFinalQuizChange(
                      "finalQuizEndTime",
                      e.target.value,
                    )
                  }
                  required
                />
              </div>

              <button type="submit" disabled={isSubmittingFinalQuizEdit}>
                {isSubmittingFinalQuizEdit ? "Submitting..." : "Submit"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsEditingFinalQuizDateAndTime(false);
                  setError("");
                }}
                disabled={isSubmittingFinalQuizEdit}
              >
                Cancel
              </button>
            </form>
          )}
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
                  <th>Action</th>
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

                      {/* DATE */}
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

                      {/* START TIME */}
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

                      {/* END TIME */}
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

                      {/* DURATION */}
                      <td>
                        {duration ? duration.label : "—"}

                        {duration && duration.totalMinutes < 60 && (
                          <span className="error-message">
                            {" "}
                            (Minimum 1 hour)
                          </span>
                        )}
                      </td>

                      {/* DELETE */}
                      <td>
                        <button
                          type="button"
                          onClick={() => handleDeleteClick(session)}
                          disabled={submitting || deleting}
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

          {/* FINAL QUIZ INFORMATION */}

          <div className="final-quiz-section">
            <h3>Final Quiz</h3>

            <p>
              The final quiz must take place between one and seven days after
              the last session.
            </p>

            {(() => {
              const limits = getFinalQuizDateLimits();

              return (
                <>
                  <div>
                    <label htmlFor="finalQuizDate">Final Quiz Date</label>

                    <input
                      id="finalQuizDate"
                      type="date"
                      value={finalQuiz.finalQuizDate}
                      min={limits.min}
                      max={limits.max}
                      disabled={!limits.min}
                      onChange={(e) =>
                        setFinalQuiz((previous) => ({
                          ...previous,
                          finalQuizDate: e.target.value,
                        }))
                      }
                    />

                    {limits.min && (
                      <small>
                        Permitted dates: {limits.min} to {limits.max}
                      </small>
                    )}
                  </div>

                  <div>
                    <label htmlFor="finalQuizStartTime">Start Time</label>

                    <input
                      id="finalQuizStartTime"
                      type="time"
                      value={finalQuiz.finalQuizStartTime}
                      onChange={(e) =>
                        setFinalQuiz((previous) => ({
                          ...previous,
                          finalQuizStartTime: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <div>
                    <label htmlFor="finalQuizEndTime">End Time</label>

                    <input
                      id="finalQuizEndTime"
                      type="time"
                      min={finalQuiz.finalQuizStartTime || undefined}
                      value={finalQuiz.finalQuizEndTime}
                      onChange={(e) =>
                        setFinalQuiz((previous) => ({
                          ...previous,
                          finalQuizEndTime: e.target.value,
                        }))
                      }
                    />
                  </div>
                </>
              );
            })()}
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
              setSessions((previousSessions) =>
                previousSessions.map((session, index) => ({
                  sessionNumber: index + 1,
                  sessionDate: "",
                  startTime: "",
                  endTime: "",
                })),
              );

              setError("");
              setSuccess("");
            }}
          >
            Cancel
          </button>
        </div>
      )}

      {deletingSession && (
        <div className="confirmation-modal-overlay">
          <div
            className="confirmation-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-session-title"
          >
            <h3 id="delete-session-title">Confirm Session Deletion</h3>

            <p>
              Are you sure you want to delete Session{" "}
              {deletingSession.sessionNumber}?
            </p>

            <p>
              This action cannot be undone, and the total number of sessions in
              this class will decrease by one.
            </p>

            <div className="confirmation-modal-actions">
              <button
                type="button"
                onClick={handleCancelDelete}
                disabled={deleting}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                {deleting ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>
          </div>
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
