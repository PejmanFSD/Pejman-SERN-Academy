import { useState } from "react";
import {
  useNavigate,
  useLocation, // For hiding the button of the current page
} from "react-router-dom";
import MySchool from "../schools/MySchool";
import TeacherMySchools from "../schools/TeacherMySchools";
import TeacherMyExpertise from "./TeacherMyExpertise";

export default function Profile({
  currentUser,
  setIsProfileEditing,
  isLoggingOut,
  isDeleting,
  setIsDeleting,
}) {
  const [editingId, setEditingId] = useState(null);
  const [reconsideringId, setReconsideringId] = useState(null);
  const [reconsiderationMessage, setReconsiderationMessage] = useState("");
  const [isResubmitting, setIsResubmitting] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const handleEditMyProfile = () => {
    navigate("/edit-profile");
    setIsProfileEditing(true);
  };
  return (
    <div>
      {currentUser && !isLoggingOut && <h1>My Profile</h1>}
      {currentUser &&
        !isLoggingOut &&
        !isDeleting &&
        !editingId &&
        !reconsideringId && (
          <div>
            <div>
              <strong>Username: </strong>
              {currentUser.username}
            </div>
            <div>
              <strong>Role: </strong>
              {currentUser.role}
            </div>
          </div>
        )}
      <br />
      {currentUser?.role === "Principal" && (
        <MySchool
          isDeleting={isDeleting}
          setIsDeleting={setIsDeleting}
          editingId={editingId}
          setEditingId={setEditingId}
          reconsideringId={reconsideringId}
          setReconsideringId={setReconsideringId}
          reconsiderationMessage={reconsiderationMessage}
          setReconsiderationMessage={setReconsiderationMessage}
          isResubmitting={isResubmitting}
          setIsResubmitting={setIsResubmitting}
        />
      )}
      {currentUser?.role === "Teacher" && <TeacherMySchools />}
      {currentUser?.role === "Teacher" && <TeacherMyExpertise />}
      {currentUser?.role === "Teacher" && (
        <button onClick={() => navigate("/teacher/classes")}>My Classes</button>
      )}
      {currentUser?.role === "Teacher" && (
        <button onClick={() => navigate("/teacher/classes/create")}>
          Create New Class
        </button>
      )}
      {currentUser &&
        !isLoggingOut &&
        !isDeleting &&
        !editingId &&
        !reconsideringId && (
          <div>
            <button onClick={handleEditMyProfile}>Edit My Profile</button>
          </div>
        )}
    </div>
  );
}
