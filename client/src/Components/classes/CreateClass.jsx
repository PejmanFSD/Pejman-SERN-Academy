import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

export default function CreateClass() {
  const navigate = useNavigate();

  const [schools, setSchools] = useState([]);
  const [subjects, setSubjects] = useState([]);

  const [formData, setFormData] = useState({
    className: "",
    schoolId: "",
    subjectId: "",
    capacity: "",
    numberOfSessions: "",
    startDate: "",
    endDate: "",
  });

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Fetch the teacher's approved schools
  // and their eligible subjects.
  useEffect(() => {
    const fetchCreateData = async () => {
      try {
        const response = await fetch("/teachers/my-approved-schools", {
          credentials: "include",
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Unable to load approved schools.");
        }

        setSchools(data.schools || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchCreateData();
  }, []);

  // Update form fields
  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // Change school and load its eligible subjects

  const handleSchoolChange = async (e) => {
    const schoolId = e.target.value;

    setFormData((prev) => ({
      ...prev,
      schoolId,
      subjectId: "",
    }));

    setSubjects([]);
    setError("");

    if (!schoolId) return;

    try {
      const response = await fetch(
        `/teachers/schools/${schoolId}/eligible-subjects`,
        {
          credentials: "include",
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load eligible subjects.");
      }

      setSubjects(data.subjects || []);
    } catch (err) {
      setError(err.message);
    }
  };

  // Submit new class
  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");

    if (!formData.className.trim()) {
      setError("Please enter a class name.");
      return;
    }

    if (!formData.schoolId) {
      setError("Please select a school.");
      return;
    }

    if (!formData.subjectId) {
      setError("Please select a subject.");
      return;
    }

    if (
      !Number.isInteger(Number(formData.capacity)) ||
      Number(formData.capacity) <= 0
    ) {
      setError("Capacity must be a positive integer.");
      return;
    }

    try {
      setSubmitting(true);

      const response = await fetch("/teachers/classes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          className: formData.className.trim(),
          schoolId: Number(formData.schoolId),
          subjectId: Number(formData.subjectId),
          capacity: Number(formData.capacity),
          numberOfSessions: Number(formData.numberOfSessions),
          startDate: formData.startDate,
          endDate: formData.endDate,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to create the class.");
      }

      setMessage(
        "Your class has been submitted successfully and is awaiting principal approval.",
      );

      setFormData({
        className: "",
        schoolId: "",
        subjectId: "",
        capacity: "",
      });

      setSubjects([]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <p>Loading class creation form...</p>;
  }

  return (
    <div className="create-class-container">
      <h2>Create New Class</h2>

      {error && <p className="error-message">{error}</p>}
      {message && <p className="success-message">{message}</p>}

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
            <label htmlFor="subjectId">Subject</label>
            <select
              id="subjectId"
              name="subjectId"
              value={formData.subjectId}
              onChange={handleChange}
              disabled={!formData.schoolId || subjects.length === 0}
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
              min={formData.startDate || undefined}
              value={formData.endDate}
              onChange={handleChange}
              required
            />
          </div>

          <button type="submit" disabled={submitting}>
            {submitting ? "Submitting..." : "Create Class"}
          </button>

          <button type="button" onClick={() => navigate("/teachers/classes")}>
            Cancel
          </button>
        </form>
      )}
    </div>
  );
}
