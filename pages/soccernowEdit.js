import React from "react";
import Head from "next/head";
import RosterEditor from "../components/RosterEditor";
import LoginGate from "../components/LoginGate";
import AdminShell from "../components/AdminShell";

// /soccernowEdit: admin roster editor behind the login.
// /soccernow reuses this page with isEditMode={false} (public, no login).
function EditSoccerNow({ isEditMode = true }) {
  if (!isEditMode) return <RosterEditor isEditMode={false} />;
  return (
    <AdminShell>
      <Head>
        <title>Roster · SoccerNow admin</title>
      </Head>
      <LoginGate title="SoccerNow admin">
        <RosterEditor isEditMode />
      </LoginGate>
    </AdminShell>
  );
}

export default EditSoccerNow;
