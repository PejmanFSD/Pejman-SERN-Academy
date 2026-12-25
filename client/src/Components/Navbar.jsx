import { useEffect } from "react";
import {
  useNavigate,
  useLocation, // For hiding the button of the current page
} from "react-router-dom";

export default function Navbar({
  error,
  setError,
  currentUser,
  setCurrentUser,
  isLoggingOut,
  setIsLoggingOut,
  users,
  setUsers,
  userCount,
  setUserCount,
  isAuthChecked,
  isDeleting,
  setIsDeleting,
  // setFlash,
  isProfileEditing,
  // theme,
  // setTheme,
  isCreatingBox,
  setIsCreatingBox,
  isG5,
  setIsG5,
  isTodos,
  setIsTodos,
  rejectingSchoolId,
  approvingSchoolId,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const handleLogout = () => {
    setIsLoggingOut(true);
  };
  const handleLogoutYes = async () => {
    try {
      const response = await fetch("/logout", {
        method: "POST",
        credentials: "include",
      });
      const json = await response.json();
      if (!response.ok) {
        // setFlash(json.error || "Logout failed");
        return;
      }
      setCurrentUser(null);
      // setFlash(json.message);
      navigate("/");
    } catch (err) {
      console.error("Logout failed:", err);
      // setFlash("Network error during logout");
    }
    setIsLoggingOut(false);
  };
  const handleLogoutNo = () => {
    setIsLoggingOut(false);
  };
  const renderCreateBoxPage = () => {
    setIsCreatingBox(true);
    navigate("/G5/newG5Box");
  };
  const renderG5 = () => {
    setIsG5(true);
    navigate("/G5");
  };
  const renderTodos = () => {
    setIsTodos(true);
    navigate("/Todos");
  };
  // Fetching the total number of the registered users:
  useEffect(() => {
    const fetchUserCount = async () => {
      const res = await fetch("/users/count");
      const data = await res.json();
      setUserCount(data.count);
    };
    fetchUserCount();
  }, []);
  return (
    <div>
      {currentUser && (
        <div>
          Welcome {currentUser.username} - {currentUser.role}!
        </div>
      )}
      <nav>
        <div>
          Number of registered users: <strong>{userCount}</strong>
        </div>
        {!isLoggingOut &&
          approvingSchoolId === null &&
          rejectingSchoolId === null && (
            <button onClick={() => navigate("/register")}>Register</button>
          )}
        {!isLoggingOut &&
          approvingSchoolId === null &&
          rejectingSchoolId === null && (
            <button onClick={() => navigate("/login")}>Login</button>
          )}
        {!isLoggingOut &&
          approvingSchoolId === null &&
          rejectingSchoolId === null && (
            <button onClick={handleLogout}>Logout</button>
          )}
        {currentUser &&
          currentUser.role === "Admin" &&
          !error &&
          !isLoggingOut &&
          approvingSchoolId === null &&
          rejectingSchoolId === null && (
            <button onClick={() => navigate("/users")}>All users</button>
          )}
        {currentUser &&
          !error &&
          !isLoggingOut &&
          approvingSchoolId === null &&
          rejectingSchoolId === null && (
            <button onClick={() => navigate("/profile")}>My Profile</button>
          )}
        {currentUser &&
          currentUser.role === "Teacher" &&
          !error &&
          !isLoggingOut && (
            <button onClick={() => navigate("/all-schools")}>
              Schools' list
            </button>
          )}
        {currentUser &&
          currentUser.role === "Principal" &&
          !error &&
          !isLoggingOut && (
            <button onClick={() => navigate("/add-school")}>Add School</button>
          )}
        {currentUser &&
          currentUser.role === "Principal" &&
          !error &&
          !isLoggingOut && (
            <button onClick={() => navigate("/principal/classes/create")}>
              Create New Class
            </button>
          )}
        {currentUser &&
          currentUser.role === "Principal" &&
          !error &&
          !isLoggingOut && (
            <button onClick={() => navigate("/principal/all-classes")}>
              All Classes
            </button>
          )}
        {currentUser &&
          currentUser.role === "Principal" &&
          !error &&
          !isLoggingOut && (
            <>
              <button onClick={() => navigate("/pending-classes")}>
                Pending Classes
              </button>

              <button
                onClick={() => navigate("/principal/class-reconsiderations")}
              >
                Class Reconsiderations
              </button>
            </>
          )}
        {currentUser &&
          location.pathname !== "/G5" &&
          !isLoggingOut &&
          !isDeleting &&
          !isProfileEditing &&
          // !isAdEditing &&
          !isCreatingBox &&
          !error &&
          approvingSchoolId === null &&
          rejectingSchoolId === null && <button onClick={renderG5}>G5</button>}
        {currentUser &&
          location.pathname !== "/Todos" &&
          !isLoggingOut &&
          !isDeleting &&
          !isProfileEditing &&
          // !isAdEditing &&
          !error &&
          approvingSchoolId === null &&
          rejectingSchoolId === null && (
            <button onClick={renderTodos}>Todos</button>
          )}
        {isLoggingOut && (
          <div>
            <div>Are you sure you want to logout?</div>
            <div>
              <button onClick={handleLogoutYes}>Yes</button>
              <button onClick={handleLogoutNo}>No</button>
            </div>
          </div>
        )}
      </nav>
    </div>
  );
}
