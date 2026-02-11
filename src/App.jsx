import { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './views/Dashboard';
import Magazzino from './views/Magazzino';
import Cantieri from './views/Cantieri';
import Clienti from './views/Clienti';
import Fatturazione from './views/Fatturazione';
import DettaglioCliente from './views/DettaglioCliente';

import './App.css';

function App() {
  
  const [currentView, setCurrentView] = useState('dashboard');

  // STATI UNIFICATI
  const [articoli, setArticoli] = useState([]);
  const [cantieri, setCantieri] = useState([]);
  const [clienti, setClienti] = useState([]);
  const [interventi, setInterventi] = useState([]);
  const [clienteSelezionato, setClienteSelezionato] = useState(null);
  const [filtroCliente, setFiltroCliente] = useState(null);

  // Caricamento dati dal Backend
  const fetchAllData = async () => {
    try {
      const [resArticoli, resCantieri, resClienti] = await Promise.all([
        fetch('http://localhost:5000/api/articoli'),
        fetch('http://localhost:5000/api/cantieri'),
        fetch('http://localhost:5000/api/clienti')
      ]);

      let dataCantieri = [];
      if (resArticoli.ok) setArticoli(await resArticoli.json());
      if (resCantieri.ok) {
        dataCantieri = await resCantieri.json();
        setCantieri(dataCantieri);
      }
      if (resClienti.ok) setClienti(await resClienti.json());

      return { cantieri: dataCantieri };
    } catch (err) {
      console.error("Errore nel caricamento dati dal server:", err);
      return null;
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  // Funzioni di Backup
  const esportaBackup = () => {
    const dataBackup = { 
      articoli, 
      cantieri, 
      clienti, // Aggiunto anche clienti al backup
      interventi, 
      dataEsportazione: new Date().toLocaleString() 
    };

    const blob = new Blob([JSON.stringify(dataBackup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `backup_artigiano_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const importaBackup = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const dati = JSON.parse(event.target.result);
        if (dati.clienti) setClienti(dati.clienti);
        if (dati.articoli) setArticoli(dati.articoli);
        if (dati.cantieri) setCantieri(dati.cantieri);
        if (dati.interventi) setInterventi(dati.interventi);
        alert("✅ Dati ripristinati con successo!");
      } catch (err) {
        alert("❌ Errore nel caricamento del file.");
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="dashboard-container">
      <Sidebar
        currentView={currentView}
        setCurrentView={(view) => {
          setCurrentView(view);
          setClienteSelezionato(null); // Resetta il dettaglio se si cambia sezione
        }}
        onExport={esportaBackup}
      />

      <main className="main-content">
        {currentView === 'dashboard' && (
          <Dashboard
            clientiDb={clienti}
            refreshData={fetchAllData}
          />
        )}

        {currentView === 'magazzino' && (
          <Magazzino
            articoli={articoli}
            setArticoli={setArticoli}
            refreshData={fetchAllData}
          />
        )}

        {currentView === 'cantieri' && (
          <Cantieri
            clienti={clienti}
            articoli={articoli}
            setArticoli={setArticoli}
            cantieri={cantieri}
            setCantieri={setCantieri}
            filtroCliente={filtroCliente}
            setFiltroCliente={setFiltroCliente}
            refreshData={fetchAllData}
          />
        )}

        {currentView === 'clienti' && (
          !clienteSelezionato ? (
            <Clienti
              clienti={clienti}
              setClienti={setClienti}
              setView={setCurrentView}
              setFiltroCliente={setFiltroCliente}
              onSelezionaCliente={(cl) => setClienteSelezionato(cl)}
              refreshData={fetchAllData}
            />
          ) : (
            <DettaglioCliente
              cliente={clienteSelezionato}
              onBack={() => setClienteSelezionato(null)}
            />
          )
        )}

        {currentView === 'fatturazione' && (
          <Fatturazione />
        )}
      </main>
    </div>
  );
}

export default App;