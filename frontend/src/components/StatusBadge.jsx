const styles = {
  active: "bg-[#E3E6D3] text-[#4F5D2F]",
  Present: "bg-[#E3E6D3] text-[#4F5D2F]",
  Absent: "bg-[#F0DAD3] text-[#8B3A2B]",
  Late: "bg-[#F3E3C3] text-[#8A5A12]",
  Excused: "bg-[#DCE4EC] text-[#3E5974]",
  inactive: "bg-sand text-ink",
  Good: "bg-[#E3E6D3] text-[#4F5D2F]",
  Fair: "bg-[#F3E3C3] text-[#8A5A12]",
  "Needs Repair": "bg-[#F0DAD3] text-[#8B3A2B]",
  Retired: "bg-sand text-ink",
};

export default function StatusBadge({ value }) {
  if (!value) return <span className="text-xs text-ink/50">—</span>;
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${styles[value] || "bg-sand text-ink"}`}>
      {value}
    </span>
  );
}