// AGGIUNGI onExport e onImport qui dentro:
export default function Sidebar({ setCurrentView, currentView, onExport, onImport }) {
  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: '📊' },
    { id: 'magazzino', label: 'Magazzino', icon: '📦' },
    { id: 'cantieri', label: 'Cantieri', icon: '🏗️' },
    { id: 'clienti', label: 'Clienti', icon: '👥' },
    { id: 'fatturazione', label: 'Fatturazione', icon: '📄' },
  ];

  return (
    <aside className="sidebar">
      <div className="logo">🛠️ ERP Artigiano</div>
      <nav>
        {menuItems.map((item) => (
          <a
            key={item.id}
            href="#"
            className={currentView === item.id ? 'active' : ''}
            onClick={(e) => {
              e.preventDefault();
              setCurrentView(item.id);
            }}
          >
            {item.icon} {item.label}
          </a>
        ))}
      </nav>
      
      <div className="sidebar-footer">
        {/* Ora onExport e onImport funzioneranno correttamente */}
        <button onClick={onExport} className="btn-sidebar-action">
          💾 Esporta Dati
        </button>
        
        <label className="btn-sidebar-action upload-label">
          📂 Carica Backup
          <input 
            type="file" 
            accept=".json" 
            onChange={onImport} 
            style={{ display: 'none' }} 
          />
        </label>
      </div>
    </aside>
  );
}