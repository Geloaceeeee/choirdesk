export const ROLE_LABELS = {
  admin: "Admin",
  officer: "Officer",
  secretary: "Secretary",
  librarian: "Librarian",
  custodian: "Costume Custodian",
  member: "Member",
};

export const roleLabel = (role) => ROLE_LABELS[role] || role;