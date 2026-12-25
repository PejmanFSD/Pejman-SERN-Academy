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

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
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

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");

      const response = await fetch("/principals/classes", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      });

      const data = await response.json();

      console.log("Create Class Response:", {
        status: response.status,
        data,
      });

      if (!response.ok) {
        throw new Error(data.message || "Could not create the class.");
      }

      setSuccess(data.message);

      // Optionally navigate to the newly created class.
      // navigate(`/principal/classes/${data.classId}`);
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
        <form onSubmit={handleSubmit}>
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
              min={
                formData.startDate ? getNextDate(formData.startDate) : undefined
              }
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
              min={formData.endDate || undefined}
              value={formData.finalQuizDate}
              onChange={handleChange}
              required
            />
          </div>
          <button type="submit" disabled={submitting}>
            {submitting ? "Submitting..." : "Create Class"}
          </button>

          <button type="button" onClick={() => navigate("/profile")}>
            Cancel
          </button>
        </form>
      )}
    </div>
  );
}
