import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

export default function CreateClass() {
  const navigate = useNavigate();

  const [schools, setSchools] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);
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
  const [showSessionForm, setShowSessionForm] = useState(false);

  const [sessions, setSessions] = useState([]);

  const [finalQuizTimes, setFinalQuizTimes] = useState({
    startTime: "",
    endTime: "",
  });

  useEffect(() => {
    const fetchSchools = async () => {
      try {
        const response = await fetch("/principals/my-schools", {
          credentials: "include",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Could not retrieve schools.");
        }

        setSchools(data.schools || []);
      } catch (error) {
        setError(error.message);
      }
    };

    fetchSchools();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (["startDate", "endDate", "numberOfSessions"].includes(name)) {
      setShowSessionForm(false);
      setSessions([]);
      setFinalQuizTimes({
        startTime: "",
        endTime: "",
      });
    }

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
  };

  const handleSchoolChange = async (e) => {
    const schoolId = e.target.value;

    setFormData((previous) => ({
      ...previous,
      schoolId,
      teacherId: "",
      subjectId: "",
    }));

    setTeachers([]);
    setSubjects([]);
    setError("");

    if (!schoolId) return;

    try {
      const response = await fetch(
        `/principals/schools/${schoolId}/approved-teachers`,
        { credentials: "include" },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not retrieve teachers.");
      }

      setTeachers(data.teachers || []);
    } catch (error) {
      setError(error.message);
    }
  };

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
        { credentials: "include" },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not retrieve subjects.");
      }

      setSubjects(data.subjects || []);
    } catch (error) {
      setError(error.message);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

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
        ...formData,
        sessions,
        finalQuizTimes,
      };

      const response = await fetch("/principals/classes", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not create the class.");
      }

      setSuccess(data.message);

      setShowSessionForm(false);

      console.log("Created Class:", data);
    } catch (error) {
      console.error("Create Class Error:", error);

      setError(error.message || "Could not create the class.");
    } finally {
      setSubmitting(false);
    }
  };

  const getNextDate = (date) => {
    const nextDate = new Date(`${date}T00:00:00`);
    nextDate.setDate(nextDate.getDate() + 1);

    return nextDate.toISOString().split("T")[0];
  };

  const addDays = (dateString, days) => {
    const date = new Date(`${dateString}T00:00:00Z`);

    date.setUTCDate(date.getUTCDate() + days);

    return date.toISOString().split("T")[0];
  };

  const getMinimumEndDate = () => {
    if (!formData.startDate || !formData.numberOfSessions) {
      return "";
    }

    return addDays(formData.startDate, Number(formData.numberOfSessions));
  };

  const minEndDate = getMinimumEndDate();

  const minFinalQuizDate = formData.endDate ? addDays(formData.endDate, 1) : "";

  const handleAssignSessions = () => {
    const number = Number(formData.numberOfSessions);

    const newSessions = Array.from({ length: number }, (_, index) => ({
      sessionNumber: index + 1,
      sessionDate: "",
      startTime: "",
      endTime: "",
    }));

    setSessions(newSessions);

    setFinalQuizTimes({
      startTime: "",
      endTime: "",
    });

    setShowSessionForm(true);

    setError("");
    setSuccess("");
  };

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

    if (!Number.isInteger(Number(capacity)) || Number(capacity) <= 0) {
      return false;
    }

    if (
      !Number.isInteger(Number(numberOfSessions)) ||
      Number(numberOfSessions) <= 0
    ) {
      return false;
    }

    if (endDate < minEndDate) return false;

    if (finalQuizDate < minFinalQuizDate) return false;

    return true;
  };

  const getSessionDateLimits = (index) => {
    const previousDate =
      index === 0 ? formData.startDate : sessions[index - 1].sessionDate;

    const minDate =
      index === 0
        ? formData.startDate
        : previousDate
          ? addDays(previousDate, 1)
          : "";

    const remainingSessions = sessions.length - index - 1;

    const maxDate = addDays(formData.endDate, -remainingSessions);

    return {
      minDate,
      maxDate,
    };
  };

  const handleSessionChange = (index, field, value) => {
    setSessions((previous) => {
      const updated = previous.map((session) => ({
        ...session,
      }));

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
  };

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

    const start = startHours * 60 + startMinutes;
    const end = endHours * 60 + endMinutes;

    const difference = end - start;

    if (difference < 60) return "";

    const hours = Math.floor(difference / 60);
    const minutes = difference % 60;

    return `${hours}h ${minutes}m`;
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
  };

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

      if (
        !getMinimumEndTime(session.startTime) ||
        session.endTime < getMinimumEndTime(session.startTime)
      ) {
        return false;
      }

      previousDate = session.sessionDate;
    }

    if (
      !finalQuizTimes.startTime ||
      !finalQuizTimes.endTime ||
      !getMinimumEndTime(finalQuizTimes.startTime) ||
      finalQuizTimes.endTime < getMinimumEndTime(finalQuizTimes.startTime)
    ) {
      return false;
    }

    return true;
  };

  return (
    <div className="create-class-container">
      <h2>Create New Class</h2>

      {error && <p className="error-message">{error}</p>}
      {success && <p className="success-message">{success}</p>}

      {schools.length === 0 ? (
        <p>
          You cannot create a class because you haven't been accepted by any
          school yet.
        </p>
      ) : (
        <form onSubmit={(e) => e.preventDefault()}>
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
            <label htmlFor="schoolId">School</label>
            <select
              id="schoolId"
              name="schoolId"
              value={formData.schoolId}
              onChange={handleSchoolChange}
              required
            >
              <option value="">Select a school</option>

              {schools.map((school) => (
                <option key={school.school_id} value={school.school_id}>
                  {school.school_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="teacherId">Teacher</label>

            <select
              id="teacherId"
              name="teacherId"
              value={formData.teacherId}
              onChange={handleTeacherChange}
              disabled={!formData.schoolId || teachers.length === 0}
              required
            >
              <option value="">Select a teacher</option>

              {teachers.map((teacher) => (
                <option key={teacher.teacher_id} value={teacher.teacher_id}>
                  {teacher.username}
                </option>
              ))}
            </select>

            {formData.schoolId && teachers.length === 0 && (
              <p>No approved teachers are available for this school.</p>
            )}
          </div>
          <div>
            <label htmlFor="subjectId">Subject</label>
            <select
              id="subjectId"
              name="subjectId"
              value={formData.subjectId}
              onChange={handleChange}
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

            {formData.schoolId && subjects.length === 0 && (
              <p>You don't have any eligible subjects for this school.</p>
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
              step="1"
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
          {/* <button type="submit" disabled={submitting}>
            {submitting ? "Submitting..." : "Create Class"}
          </button> */}
          <button
            type="button"
            onClick={handleAssignSessions}
            disabled={!isClassFormValid()}
          >
            Assign Sessions
          </button>

          <button type="button" onClick={() => navigate("/profile")}>
            Cancel
          </button>
        </form>
      )}
      {showSessionForm && (
        <form onSubmit={handleSubmit}>
          <h2>Assign Sessions</h2>

          <p>
            Class: <strong>{formData.className}</strong>
          </p>

          <p>Number of sessions: {formData.numberOfSessions}</p>

          <p>
            Class period: {formData.startDate} - {formData.endDate}
          </p>

          <hr />

          {sessions.map((session, index) => {
            const { minDate, maxDate } = getSessionDateLimits(index);

            return (
              <div key={session.sessionNumber} className="session-row">
                <h3>Session {session.sessionNumber}</h3>

                <div>
                  <label>Session Date</label>

                  <input
                    type="date"
                    value={session.sessionDate}
                    min={minDate || undefined}
                    max={maxDate}
                    disabled={index > 0 && !sessions[index - 1].sessionDate}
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
                    required
                  />
                </div>

                <div>
                  <label>End Time</label>

                  <input
                    type="time"
                    value={session.endTime}
                    min={getMinimumEndTime(session.startTime)}
                    disabled={!getMinimumEndTime(session.startTime)}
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

          {/* Final Quiz */}

          <div className="final-quiz-row">
            <h3>Final Quiz</h3>

            <div>
              <label>Final Quiz Date</label>

              <input type="date" value={formData.finalQuizDate} readOnly />
            </div>

            <div>
              <label>Start Time</label>

              <input
                type="time"
                value={finalQuizTimes.startTime}
                onChange={(e) =>
                  handleFinalQuizTimeChange("startTime", e.target.value)
                }
                required
              />
            </div>

            <div>
              <label>End Time</label>

              <input
                type="time"
                value={finalQuizTimes.endTime}
                min={getMinimumEndTime(finalQuizTimes.startTime)}
                disabled={!getMinimumEndTime(finalQuizTimes.startTime)}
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

          <button type="submit" disabled={!isScheduleValid() || submitting}>
            {submitting ? "Creating Class..." : "Create Class"}
          </button>

          <button
            type="button"
            onClick={() => setShowSessionForm(false)}
            disabled={submitting}
          >
            Back to Class Information
          </button>
        </form>
      )}
    </div>
  );
}
