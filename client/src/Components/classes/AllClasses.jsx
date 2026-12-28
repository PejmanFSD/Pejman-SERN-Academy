import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./AllClasses.css";

export default function AllClasses() {
  const [classes, setClasses] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedClass, setSelectedClass] = useState(null);
  const [deletingClassId, setDeletingClassId] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const navigate = useNavigate();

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
  }, [currentPage, refreshKey]);

  const handleDeleteClass = async () => {
    if (!selectedClass) return;

    const classId = selectedClass.class_id;

    setDeletingClassId(classId);
    setDeleteError("");

    try {
      const response = await fetch(`/principal/classes/${classId}`, {
        method: "DELETE",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not delete the class.");
      }

      // Close the confirmation modal.
      setSelectedClass(null);

      // If the deleted class was the only item on this page,
      // go back one page (unless we're already on page 1).
      if (classes.length === 1 && currentPage > 1) {
        setCurrentPage((previous) => previous - 1);
      } else {
        // Reload the current page.
        setRefreshKey((previous) => previous + 1);
      }
    } catch (error) {
      setDeleteError(error.message || "Something went wrong.");
    } finally {
      setDeletingClassId(null);
    }
  };

  const hasClassStarted = (startDate) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Treat the database date as a local calendar date.
    const [year, month, day] = String(startDate)
      .split("T")[0]
      .split("-")
      .map(Number);

    const classStartDate = new Date(year, month - 1, day);
    classStartDate.setHours(0, 0, 0, 0);

    return today >= classStartDate;
  };

  const formatDate = (dateValue) => {
    if (!dateValue) return "—";

    const datePart = String(dateValue).split("T")[0];
    const [year, month, day] = datePart.split("-");

    return new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
    ).toLocaleDateString();
  };

  const formatTime = (timeValue) => {
    if (!timeValue) return "—";

    // SQL TIME values may arrive with seconds or a date prefix.
    const timePart = String(timeValue).split("T").pop().slice(0, 5);

    const [hours, minutes] = timePart.split(":");

    if (hours === undefined || minutes === undefined) {
      return "—";
    }

    const date = new Date();
    date.setHours(Number(hours), Number(minutes), 0, 0);

    return date.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const getClassStatus = (startDate, endDate) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const parseDate = (dateValue) => {
      const [year, month, day] = String(dateValue)
        .split("T")[0]
        .split("-")
        .map(Number);

      return new Date(year, month - 1, day);
    };

    const classStartDate = parseDate(startDate);
    const classEndDate = parseDate(endDate);

    if (today < classStartDate) {
      return "Not Started";
    }

    if (today > classEndDate) {
      return "Finished";
    }

    return "In Progress";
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

      {selectedClass && (
        <div className="delete-modal-overlay">
          <div
            className="delete-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
          >
            <h3 id="delete-modal-title">Confirm Deletion</h3>

            <p>
              Are you sure you want to delete class{" "}
              <strong>{selectedClass.class_name}</strong>?
            </p>

            {deleteError && <p className="delete-modal-error">{deleteError}</p>}

            <div className="delete-modal-actions">
              <button
                className="confirm-delete-button"
                onClick={handleDeleteClass}
                disabled={deletingClassId !== null}
              >
                {deletingClassId !== null ? "Deleting..." : "Yes"}
              </button>

              <button
                className="cancel-delete-button"
                onClick={() => {
                  if (deletingClassId === null) {
                    setSelectedClass(null);
                    setDeleteError("");
                  }
                }}
                disabled={deletingClassId !== null}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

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
                  <th>Number of Sessions</th>
                  <th>Quiz Start Time</th>
                  <th>Quiz End Time</th>
                  <th>Action</th>
                  <th>Class Status</th>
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
                    <td>{classItem.number_of_sessions}</td>
                    <td>{formatTime(classItem.final_quiz_start_time)}</td>
                    <td>{formatTime(classItem.final_quiz_end_time)}</td>
                    <td>
                      <div className="all-classes-actions">
                        <button
                          className="edit-btn"
                          disabled={hasClassStarted(classItem.start_date)}
                          onClick={() =>
                            navigate(
                              `/principal/classes/${classItem.class_id}/edit`,
                            )
                          }
                        >
                          Edit
                        </button>

                        <button
                          className="delete-class-button"
                          onClick={() => {
                            setDeleteError("");
                            setSelectedClass(classItem);
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`class-status ${getClassStatus(
                          classItem.start_date,
                          classItem.end_date,
                        )
                          .toLowerCase()
                          .replace(" ", "-")}`}
                      >
                        {getClassStatus(
                          classItem.start_date,
                          classItem.end_date,
                        )}
                      </span>
                    </td>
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
