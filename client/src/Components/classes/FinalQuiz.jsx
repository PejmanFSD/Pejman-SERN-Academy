
import { useNavigate, useParams } from "react-router-dom";

export default function FinalQuiz() {
  const { classId } = useParams();
  const navigate = useNavigate();

  return (
    <div className="final-quiz-container">
      <h2>Create Final Quiz</h2>

      <p>
        Class ID: {classId}
      </p>

      <p>
        The final quiz creation functionality will be implemented here.
      </p>

      <button
        type="button"
        onClick={() =>
          navigate(`/teacher/classes/${classId}/details`)
        }
      >
        Back to Class Details
      </button>
    </div>
  );
}
