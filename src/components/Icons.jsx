export const SortIcon = ({ column, sortConfig }) => {
  const iconProps = {
    width: "16", // Aumentato da 12 a 16
    height: "16", // Aumentato da 12 a 16
    viewBox: "0 0 24 24",
    fill: "none",
    strokeWidth: "2.5", // Spessore leggermente ridotto per non farlo sembrare un blocco unico
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: { verticalAlign: 'middle' }
  };

  if (sortConfig.key !== column) {
    return (
      <svg {...iconProps} stroke="#999"> {/* Grigio più scuro (da #ccc a #999) */}
        <path d="M7 15l5 5 5-5M7 9l5-5 5 5" />
      </svg>
    );
  }

  return sortConfig.direction === 'asc' ? (
    <svg {...iconProps} stroke="#2e7d32" strokeWidth="4">
      <path d="M18 15l-6-6-6 6" />
    </svg>
  ) : (
    <svg {...iconProps} stroke="#2e7d32" strokeWidth="4">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
};

export const TrashIcon = ({ size = 16, color = "currentColor" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ verticalAlign: 'middle', marginRight: '4px' }}>
    <polyline points="3 6 5 6 21 6"></polyline>
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
    <line x1="10" y1="11" x2="10" y2="17"></line>
    <line x1="14" y1="11" x2="14" y2="17"></line>
  </svg>
);

export const EditIcon = ({ size = 16, color = "currentColor" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
  </svg>
);