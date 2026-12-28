import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

export default function EditClass() {
  const navigate = useNavigate();
  const { classId } = useParams();

  const [teachers, setTeachers] = useState([]);
  const [subjects, setSubjects] = useState([]);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [classStarted, setClassStarted] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [formData, setFormData] = useState({
    schoolId: "",
    teacherId: "",
    subjectId: "",
    className: "",
    capacity: "",
    numberOfSessions: "",
    startDate: "",
    endDate: "",
    finalQuizDate: "",
  });

  const [sessions, setSessions] = useState([]);

  const [finalQuizTimes, setFinalQuizTimes] = useState({
    startTime: "",
    endTime: "",
  });

  const [showSessionForm, setShowSessionForm] = useState(false);

  // --------------------------------------------------
  // Date helpers
  // --------------------------------------------------

  const getToday = () => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Toronto",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());

    const values = Object.fromEntries(
      parts.map(({ type, value }) => [type, value]),
    );

    return `${values.year}-${values.month}-${values.day}`;
  };

  const addDays = (dateString, days) => {
    if (!dateString) return "";

    const date = new Date(`${dateString}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);

    return date.toISOString().slice(0, 10);
  };

  const getTomorrowDate = () => addDays(getToday(), 1);

  // --------------------------------------------------
  // Load existing class information
  // --------------------------------------------------

  useEffect(() => {
    const fetchClassData = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`/principal/classes/${classId}/edit`, {
          method: "GET",
          credentials: "include",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error ||
              data.message ||
              "Could not retrieve class information.",
          );
        }

        const classData = data.class;

        const alreadyStarted = classData.start_date <= getToday();

        setClassStarted(alreadyStarted);

        const lastSession = classData.sessions[classData.sessions.length - 1];

        setFormData({
          schoolId: String(classData.school_id),
          teacherId: String(classData.teacher_id),
          subjectId: String(classData.subject_id),
          className: classData.class_name,
          capacity: String(classData.capacity),
          numberOfSessions: String(classData.number_of_sessions),
          startDate: classData.start_date,
          endDate: classData.end_date,
          finalQuizDate: lastSession?.final_quiz_date || "",
        });

        setSessions(
          classData.sessions.map((session) => ({
            sessionId: session.session_id,
            sessionNumber: session.session_number,
            sessionDate: session.session_date || "",
            startTime: session.start_time || "",
            endTime: session.end_time || "",
          })),
        );

        setFinalQuizTimes({
          startTime: lastSession?.final_quiz_start_time || "",
          endTime: lastSession?.final_quiz_end_time || "",
        });

        if (alreadyStarted) return;

        // Load approved teachers.

        const teachersResponse = await fetch(
          `/principals/schools/${classData.school_id}/approved-teachers`,
          {
            credentials: "include",
          },
        );

        const teachersData = await teachersResponse.json();

        if (!teachersResponse.ok) {
          throw new Error(
            teachersData.error ||
              teachersData.message ||
              "Could not retrieve teachers.",
          );
        }

        setTeachers(teachersData.teachers || []);

        // Load eligible subjects.

        const subjectsResponse = await fetch(
          `/principals/schools/${classData.school_id}/teachers/${classData.teacher_id}/eligible-subjects`,
          {
            credentials: "include",
          },
        );

        const subjectsData = await subjectsResponse.json();

        if (!subjectsResponse.ok) {
          throw new Error(
            subjectsData.error ||
              subjectsData.message ||
              "Could not retrieve subjects.",
          );
        }

        setSubjects(subjectsData.subjects || []);
      } catch (error) {
        console.error("Load Edit Class Error:", error);
        setError(error.message || "Could not load the class.");
      } finally {
        setLoading(false);
      }
    };

    fetchClassData();
  }, [classId]);

  // --------------------------------------------------
  // Teacher and subject changes
  // --------------------------------------------------

  const handleTeacherChange = async (e) => {
    const teacherId = e.target.value;

    setFormData((previous) => ({
      ...previous,
      teacherId,
      subjectId: "",
    }));

    setSubjects([]);
    setError("");

    if (!teacherId || !formData.schoolId) return;

    try {
      const response = await fetch(
        `/principals/schools/${formData.schoolId}/teachers/${teacherId}/eligible-subjects`,
        {
          credentials: "include",
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || data.message || "Could not retrieve subjects.",
        );
      }

      setSubjects(data.subjects || []);
    } catch (error) {
      setError(error.message);
    }
  };

  // --------------------------------------------------
  // Class information changes
  // --------------------------------------------------

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((previous) => {
      const updated = {
        ...previous,
        [name]: value,
      };

      if (name === "startDate" || name === "numberOfSessions") {
        updated.endDate = "";
        updated.finalQuizDate = "";
      }

      if (name === "endDate") {
        updated.finalQuizDate = "";
      }

      return updated;
    });

    setError("");
    setSuccess("");

    if (name === "numberOfSessions") {
      const count = Number(value);

      if (Number.isSafeInteger(count) && count > 0 && count <= 100) {
        setSessions((previous) =>
          Array.from({ length: count }, (_, index) => ({
            ...(previous[index] || {}),
            sessionNumber: index + 1,
            sessionDate: previous[index]?.sessionDate || "",
            startTime: previous[index]?.startTime || "",
            endTime: previous[index]?.endTime || "",
          })),
        );
      } else {
        setSessions([]);
      }

      setFinalQuizTimes({
        startTime: "",
        endTime: "",
      });
    }
  };

  // --------------------------------------------------
  // Minimum dates
  // --------------------------------------------------

  const getMinimumEndDate = () => {
    if (!formData.startDate || !formData.numberOfSessions) {
      return "";
    }

    return addDays(formData.startDate, Number(formData.numberOfSessions));
  };

  const minEndDate = getMinimumEndDate();

  const minFinalQuizDate = formData.endDate ? addDays(formData.endDate, 1) : "";

  // --------------------------------------------------
  // Class information validation
  // --------------------------------------------------

  const isClassFormValid = () => {
    const {
      schoolId,
      teacherId,
      subjectId,
      className,
      capacity,
      numberOfSessions,
      startDate,
      endDate,
      finalQuizDate,
    } = formData;

    if (
      !schoolId ||
      !teacherId ||
      !subjectId ||
      !className.trim() ||
      !capacity ||
      !numberOfSessions ||
      !startDate ||
      !endDate ||
      !finalQuizDate
    ) {
      return false;
    }

    if (className.trim().length > 200) return false;

    if (!Number.isInteger(Number(capacity)) || Number(capacity) <= 0) {
      return false;
    }

    if (
      !Number.isInteger(Number(numberOfSessions)) ||
      Number(numberOfSessions) <= 0 ||
      Number(numberOfSessions) > 100
    ) {
      return false;
    }

    if (startDate <= getToday()) return false;
    if (endDate < minEndDate) return false;
    if (finalQuizDate < minFinalQuizDate) return false;

    return true;
  };

  // --------------------------------------------------
  // Session date limits
  // --------------------------------------------------

  const getSessionDateLimits = (index) => {
    const previousDate =
      index === 0 ? formData.startDate : sessions[index - 1]?.sessionDate;

    const minDate =
      index === 0
        ? formData.startDate
        : previousDate
          ? addDays(previousDate, 1)
          : "";

    const remainingSessions = sessions.length - index - 1;

    const maxDate = formData.endDate
      ? addDays(formData.endDate, -remainingSessions)
      : "";

    return { minDate, maxDate };
  };

  // --------------------------------------------------
  // Time helpers
  // --------------------------------------------------

  const getMinimumEndTime = (startTime) => {
    if (!startTime) return "";

    const [hours, minutes] = startTime.split(":").map(Number);
    const totalMinutes = hours * 60 + minutes + 60;

    if (totalMinutes >= 24 * 60) return "";

    const newHours = Math.floor(totalMinutes / 60);
    const newMinutes = totalMinutes % 60;

    return (
      `${String(newHours).padStart(2, "0")}:` +
      `${String(newMinutes).padStart(2, "0")}`
    );
  };

  const calculateDuration = (startTime, endTime) => {
    if (!startTime || !endTime) return "";

    const [startHours, startMinutes] = startTime.split(":").map(Number);
    const [endHours, endMinutes] = endTime.split(":").map(Number);

    const difference =
      endHours * 60 + endMinutes - (startHours * 60 + startMinutes);

    if (difference < 60) return "";

    const hours = Math.floor(difference / 60);
    const minutes = difference % 60;

    return `${hours}h ${minutes}m`;
  };

  // --------------------------------------------------
  // Session changes
  // --------------------------------------------------

  const handleSessionChange = (index, field, value) => {
    setSessions((previous) => {
      const updated = previous.map((session) => ({ ...session }));

      updated[index][field] = value;

      if (field === "sessionDate") {
        for (let i = index + 1; i < updated.length; i++) {
          const previousDate = updated[i - 1].sessionDate;
          const remainingSessions = updated.length - i - 1;

          const maxDate = addDays(formData.endDate, -remainingSessions);

          if (
            !previousDate ||
            updated[i].sessionDate <= previousDate ||
            updated[i].sessionDate > maxDate
          ) {
            updated[i].sessionDate = "";
          }
        }
      }

      if (field === "startTime") {
        const minimumEndTime = getMinimumEndTime(value);

        if (
          !minimumEndTime ||
          (updated[index].endTime && updated[index].endTime < minimumEndTime)
        ) {
          updated[index].endTime = "";
        }
      }

      return updated;
    });

    setError("");
    setSuccess("");
  };

  const handleFinalQuizTimeChange = (field, value) => {
    setFinalQuizTimes((previous) => {
      const updated = {
        ...previous,
        [field]: value,
      };

      if (field === "startTime") {
        const minimumEndTime = getMinimumEndTime(value);

        if (
          !minimumEndTime ||
          (updated.endTime && updated.endTime < minimumEndTime)
        ) {
          updated.endTime = "";
        }
      }

      return updated;
    });

    setError("");
    setSuccess("");
  };

  // --------------------------------------------------
  // Schedule validation
  // --------------------------------------------------

  const isScheduleValid = () => {
    if (sessions.length !== Number(formData.numberOfSessions)) {
      return false;
    }

    let previousDate = "";

    for (let index = 0; index < sessions.length; index++) {
      const session = sessions[index];
      const { minDate, maxDate } = getSessionDateLimits(index);

      if (!session.sessionDate || !session.startTime || !session.endTime) {
        return false;
      }

      if (session.sessionDate < minDate || session.sessionDate > maxDate) {
        return false;
      }

      if (previousDate && session.sessionDate <= previousDate) {
        return false;
      }

      const minimumEndTime = getMinimumEndTime(session.startTime);

      if (!minimumEndTime || session.endTime < minimumEndTime) {
        return false;
      }

      previousDate = session.sessionDate;
    }

    const minimumQuizEndTime = getMinimumEndTime(finalQuizTimes.startTime);

    if (
      !finalQuizTimes.startTime ||
      !finalQuizTimes.endTime ||
      !minimumQuizEndTime ||
      finalQuizTimes.endTime < minimumQuizEndTime
    ) {
      return false;
    }

    return true;
  };

  // --------------------------------------------------
  // Enable session editing
  // --------------------------------------------------

  const handleAssignSessions = () => {
    setShowSessionForm(true);
    setError("");
    setSuccess("");
  };

  // --------------------------------------------------
  // Submit updated class
  // --------------------------------------------------

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (classStarted || formData.startDate <= getToday()) {
      setError("This class has already started and can no longer be edited.");
      return;
    }

    if (!isClassFormValid()) {
      setError("Please complete the class information correctly.");
      return;
    }

    if (!isScheduleValid()) {
      setError("Please complete the session schedule correctly.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");

      const payload = {
        className: formData.className.trim(),
        teacherId: Number(formData.teacherId),
        subjectId: Number(formData.subjectId),
        capacity: Number(formData.capacity),
        numberOfSessions: Number(formData.numberOfSessions),
        startDate: formData.startDate,
        endDate: formData.endDate,
        finalQuizDate: formData.finalQuizDate,

        sessions: sessions.map((session, index) => ({
          sessionNumber: index + 1,
          sessionDate:
            index === 0
              ? formData.startDate
              : index === sessions.length - 1
                ? formData.endDate
                : session.sessionDate,
          startTime: session.startTime,
          endTime: session.endTime,
        })),

        finalQuizTimes,
      };

      const response = await fetch(`/principal/classes/${classId}`, {
        method: "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        console.error("Backend response:", data);

        throw new Error(
          data.error || data.message || "Could not update the class.",
        );
      }

      setSuccess(data.message || "Class updated successfully.");

      setTimeout(() => {
        navigate("/principal/all-classes", {
          replace: true,
        });
      }, 1200);
    } catch (error) {
      console.error("Update Class Error:", error);
      setError(error.message || "Could not update the class.");
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    setSessions((prevSessions) => {
      if (prevSessions.length === 0) return prevSessions;

      const updatedSessions = [...prevSessions];

      // First session date always matches Start Date
      updatedSessions[0] = {
        ...updatedSessions[0],
        sessionDate: formData.startDate,
      };

      // Last session date always matches End Date
      const lastIndex = updatedSessions.length - 1;

      updatedSessions[lastIndex] = {
        ...updatedSessions[lastIndex],
        sessionDate: formData.endDate,
      };

      return updatedSessions;
    });
  }, [formData.startDate, formData.endDate]);
  // --------------------------------------------------
  // Render
  // --------------------------------------------------

  if (loading) {
    return (
      <div className="create-class-container">
        <p>Loading class information...</p>
      </div>
    );
  }

  if (error && !formData.className) {
    return (
      <div className="create-class-container">
        <p className="error-message">{error}</p>

        <button
          type="button"
          onClick={() => navigate("/principal/all-classes")}
        >
          Back to All Classes
        </button>
      </div>
    );
  }

  return (
    <div className="create-class-container">
      <h2>Edit Class</h2>

      {error && <p className="error-message">{error}</p>}
      {success && <p className="success-message">{success}</p>}

      {classStarted ? (
        <>
          <p className="error-message">
            This class has already started. You can no longer edit it.
          </p>

          <button
            type="button"
            onClick={() => navigate("/principal/all-classes")}
          >
            Back to All Classes
          </button>
        </>
      ) : (
        <form onSubmit={handleSubmit}>
          {/* ---------------------------------- */}
          {/* Class information                  */}
          {/* ---------------------------------- */}

          <div>
            <label htmlFor="className">Class Name</label>
            <input
              id="className"
              type="text"
              name="className"
              value={formData.className}
              onChange={handleChange}
              maxLength={200}
              required
            />
          </div>

          <div>
            <label htmlFor="teacherId">Teacher</label>
            <select
              id="teacherId"
              value={formData.teacherId}
              onChange={handleTeacherChange}
              required
            >
              <option value="">Select a teacher</option>

              {teachers.map((teacher) => (
                <option key={teacher.teacher_id} value={teacher.teacher_id}>
                  {teacher.username}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="subjectId">Subject</label>
            <select
              id="subjectId"
              value={formData.subjectId}
              onChange={(e) =>
                setFormData((previous) => ({
                  ...previous,
                  subjectId: e.target.value,
                }))
              }
              disabled={!formData.teacherId || subjects.length === 0}
              required
            >
              <option value="">Select a subject</option>

              {subjects.map((subject) => (
                <option key={subject.subject_id} value={subject.subject_id}>
                  {subject.subject_name}
                </option>
              ))}
            </select>

            {formData.teacherId && subjects.length === 0 && (
              <p>No eligible subjects are available for this teacher.</p>
            )}
          </div>

          <div>
            <label htmlFor="capacity">Capacity</label>
            <input
              id="capacity"
              type="number"
              name="capacity"
              value={formData.capacity}
              onChange={handleChange}
              min="1"
              required
            />
          </div>

          <div>
            <label htmlFor="numberOfSessions">Number of Sessions</label>
            <input
              type="number"
              id="numberOfSessions"
              name="numberOfSessions"
              min="1"
              max="100"
              value={formData.numberOfSessions}
              onChange={handleChange}
              required
            />
          </div>

          <div>
            <label htmlFor="startDate">Start Date</label>
            <input
              type="date"
              id="startDate"
              name="startDate"
              min={getTomorrowDate()}
              value={formData.startDate}
              onChange={handleChange}
              required
            />
          </div>

          <div>
            <label htmlFor="endDate">End Date</label>
            <input
              type="date"
              id="endDate"
              name="endDate"
              min={minEndDate || undefined}
              value={formData.endDate}
              onChange={handleChange}
              required
            />
          </div>

          <div>
            <label htmlFor="finalQuizDate">Final Quiz Date</label>
            <input
              type="date"
              id="finalQuizDate"
              name="finalQuizDate"
              min={minFinalQuizDate || undefined}
              value={formData.finalQuizDate}
              onChange={handleChange}
              required
            />
          </div>

          {/* ---------------------------------- */}
          {/* Update Session Schedule button     */}
          {/* ---------------------------------- */}

          <button
            type="button"
            onClick={handleAssignSessions}
            disabled={!isClassFormValid()}
          >
            Update Session Schedule
          </button>

          {/* ---------------------------------- */}
          {/* Session schedule - always visible  */}
          {/* ---------------------------------- */}

          {sessions.map((session, index) => {
            const { minDate, maxDate } = getSessionDateLimits(index);

            return (
              <div key={session.sessionNumber} className="session-row">
                <h3>Session {session.sessionNumber}</h3>

                <div>
                  <label>Session Date</label>
                  <input
                    type="date"
                    value={
                      index === 0
                        ? formData.startDate
                        : index === sessions.length - 1
                          ? formData.endDate
                          : session.sessionDate
                    }
                    min={minDate || undefined}
                    max={maxDate || undefined}
                    disabled={
                      !showSessionForm ||
                      (index > 0 && !sessions[index - 1].sessionDate) ||
                      index === 0 ||
                      index === sessions.length - 1
                    }
                    onChange={(e) =>
                      handleSessionChange(index, "sessionDate", e.target.value)
                    }
                    required
                  />
                </div>

                <div>
                  <label>Start Time</label>
                  <input
                    type="time"
                    value={session.startTime}
                    onChange={(e) =>
                      handleSessionChange(index, "startTime", e.target.value)
                    }
                    disabled={!showSessionForm}
                    required
                  />
                </div>

                <div>
                  <label>End Time</label>
                  <input
                    type="time"
                    value={session.endTime}
                    min={getMinimumEndTime(session.startTime)}
                    disabled={
                      !showSessionForm || !getMinimumEndTime(session.startTime)
                    }
                    onChange={(e) =>
                      handleSessionChange(index, "endTime", e.target.value)
                    }
                    required
                  />
                </div>

                <div>
                  <strong>Duration:</strong>{" "}
                  {calculateDuration(session.startTime, session.endTime) ||
                    "Not assigned"}
                </div>

                <hr />
              </div>
            );
          })}

          {/* ---------------------------------- */}
          {/* Final Quiz                         */}
          {/* ---------------------------------- */}

          <div className="final-quiz-row">
            <h3>Final Quiz</h3>
            <div>{formData.finalQuizDate}</div>
            <div>
              <label>Start Time</label>
              <input
                type="time"
                value={finalQuizTimes.startTime}
                onChange={(e) =>
                  handleFinalQuizTimeChange("startTime", e.target.value)
                }
                disabled={!showSessionForm}
                required
              />
            </div>

            <div>
              <label>End Time</label>
              <input
                type="time"
                value={finalQuizTimes.endTime}
                min={getMinimumEndTime(finalQuizTimes.startTime)}
                disabled={
                  !showSessionForm ||
                  !getMinimumEndTime(finalQuizTimes.startTime)
                }
                onChange={(e) =>
                  handleFinalQuizTimeChange("endTime", e.target.value)
                }
                required
              />
            </div>

            <div>
              <strong>Duration:</strong>{" "}
              {calculateDuration(
                finalQuizTimes.startTime,
                finalQuizTimes.endTime,
              ) || "Not assigned"}
            </div>
          </div>

          <hr />

          {/* ---------------------------------- */}
          {/* Save Changes - always visible      */}
          {/* ---------------------------------- */}

          <button
            type="submit"
            disabled={submitting || !isClassFormValid() || !isScheduleValid()}
          >
            {submitting ? "Updating Class..." : "Save Changes"}
          </button>

          <button
            type="button"
            onClick={() => navigate("/principal/all-classes")}
            disabled={submitting}
          >
            Cancel
          </button>
        </form>
      )}
    </div>
  );
}
