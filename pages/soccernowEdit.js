import React from "react";
import RosterEditor from "../components/RosterEditor";
import LoginGate from "../components/LoginGate";

// /soccernowEdit: admin roster editor behind the login.
// /soccernow reuses this page with isEditMode={false} (public, no login).
function EditSoccerNow({ isEditMode = true }) {
  if (!isEditMode) return <RosterEditor isEditMode={false} />;
  return (
    <LoginGate title="SoccerNow roster">
      <RosterEditor isEditMode />
    </LoginGate>
  );
}

export default EditSoccerNow;
