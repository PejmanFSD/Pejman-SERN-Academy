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
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState("className");
  const [filterBy, setFilterBy] = useState("");
  const [filterValue, setFilterValue] = useState("");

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

  const getFilteredAndSortedClasses = () => {
    let result = [...classes];

    // 1. Search by class name
    if (searchTerm.trim() !== "") {
      result = result.filter((classItem) =>
        classItem.class_name
          .toLowerCase()
          .includes(searchTerm.trim().toLowerCase()),
      );
    }

    // 2. Filter by subject or status
    if (filterBy && filterValue) {
      if (filterBy === "subject") {
        result = result.filter(
          (classItem) => classItem.subject_name === filterValue,
        );
      }

      if (filterBy === "status") {
        result = result.filter(
          (classItem) =>
            getClassStatus(classItem.start_date, classItem.end_date) ===
            filterValue,
        );
      }
    }

    // 3. Sort the results
    result.sort((a, b) => {
      let valueA;
      let valueB;

      switch (sortBy) {
        case "className":
          valueA = a.class_name || "";
          valueB = b.class_name || "";
          break;

        case "subject":
          valueA = a.subject_name || "";
          valueB = b.subject_name || "";
          break;

        case "teacher":
          valueA = a.teacher_name || "";
          valueB = b.teacher_name || "";
          break;

        case "startDate":
          valueA = a.start_date;
          valueB = b.start_date;
          break;

        case "endDate":
          valueA = a.end_date;
          valueB = b.end_date;
          break;

        case "quizDate":
          valueA = a.quiz_date;
          valueB = b.quiz_date;
          break;

        case "capacity":
          valueA = Number(a.capacity);
          valueB = Number(b.capacity);
          break;

        case "sessions":
          valueA = Number(a.number_of_sessions);
          valueB = Number(b.number_of_sessions);
          break;

        case "status": {
          const statusOrder = {
            "Not Started": 1,
            "In Progress": 2,
            Finished: 3,
          };

          valueA = statusOrder[getClassStatus(a.start_date, a.end_date)];

          valueB = statusOrder[getClassStatus(b.start_date, b.end_date)];
          break;
        }

        default:
          return 0;
      }

      // Dates are stored as YYYY-MM-DD, so string comparison works.
      if (
        sortBy === "startDate" ||
        sortBy === "endDate" ||
        sortBy === "quizDate"
      ) {
        valueA = valueA || "";
        valueB = valueB || "";

        return String(valueA).localeCompare(String(valueB));
      }

      if (typeof valueA === "number" && typeof valueB === "number") {
        return valueA - valueB;
      }

      return String(valueA).localeCompare(String(valueB));
    });

    return result;
  };

  const displayedClasses = getFilteredAndSortedClasses();

  const subjectOptions = [
    ...new Set(
      classes.map((classItem) => classItem.subject_name).filter(Boolean),
    ),
  ];

  const statusOptions = ["Not Started", "In Progress", "Finished"];

  if (loading) {
    return <p className="all-classes-message">Loading classes...</p>;
  }

  if (error) {
    return <p className="all-classes-error">{error}</p>;
  }

  return (
    <div className="all-classes-container">
      <div className="all-classes-controls">
        {/* Search */}
        <div className="table-control">
          <label htmlFor="class-search">Search:</label>

          <input
            id="class-search"
            type="text"
            placeholder="Search by class name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        {/* Sort */}
        <div className="table-control">
          <label htmlFor="sort-classes">Sort by:</label>

          <select
            id="sort-classes"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="className">Class Name</option>
            <option value="subject">Subject</option>
            <option value="teacher">Teacher Name</option>
            <option value="startDate">Start Date</option>
            <option value="endDate">End Date</option>
            <option value="quizDate">Quiz Date</option>
            <option value="capacity">Capacity</option>
            <option value="sessions">Number of Sessions</option>
            <option value="status">Status</option>
          </select>
        </div>

        {/* Filter */}
        <div className="table-control">
          <label htmlFor="filter-classes">Filter by:</label>

          <select
            id="filter-classes"
            value={filterBy}
            onChange={(e) => {
              setFilterBy(e.target.value);
              setFilterValue("");
            }}
          >
            <option value="">Choose a filter</option>
            <option value="subject">Subject</option>
            <option value="status">Status</option>
          </select>
        </div>

        {/* Filter value */}
        {filterBy && (
          <div className="table-control">
            <label htmlFor="filter-value">
              {filterBy === "subject" ? "Select Subject:" : "Select Status:"}
            </label>

            <select
              id="filter-value"
              value={filterValue}
              onChange={(e) => setFilterValue(e.target.value)}
            >
              <option value="">All</option>

              {filterBy === "subject" &&
                subjectOptions.map((subject) => (
                  <option key={subject} value={subject}>
                    {subject}
                  </option>
                ))}

              {filterBy === "status" &&
                statusOptions.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
            </select>
          </div>
        )}

        {/* Clear controls */}
        <button
          type="button"
          className="clear-table-filters"
          onClick={() => {
            setSearchTerm("");
            setSortBy("className");
            setFilterBy("");
            setFilterValue("");
          }}
        >
          Clear
        </button>
      </div>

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
                {displayedClasses.length > 0 ? (
                  displayedClasses.map((classItem) => (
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
                  ))
                ) : (
                  <tr>
                    <td colSpan="12" className="no-classes-found">
                      No classes match your search or filter.
                    </td>
                  </tr>
                )}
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
