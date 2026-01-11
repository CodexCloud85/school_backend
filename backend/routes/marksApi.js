import { apiFetch } from "../../frontend/src/utils/api";

const API_BASE = "http://localhost:5000";

// Fetch student info (used by register pages for header box + photo)
export const fetchStudentInfo = async (std, rollNo) => {
  const res = await apiFetch(
    `${API_BASE}/api/marks/student-info?std=${std}&roll_no=${rollNo}`
  );
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.error || "Student not found");
  }
  return data.student;
};

// Fetch marks for a single term (used by annual / term-wise views)
export const fetchMarksForTerm = async (std, rollNo, term) => {
  const res = await apiFetch(
    `${API_BASE}/api/marks/student?std=${std}&roll_no=${rollNo}&term=${term}`
  );
  const data = await res.json();

  if (!data.success) {
    // No marks for this term; return empty array instead of throwing
    return [];
  }

  return data.marks || [];
};

