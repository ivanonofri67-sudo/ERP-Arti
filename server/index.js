require('dotenv').config(); // Deve essere la PRIMA riga assoluta
const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
// Debug per vedere se le variabili vengono caricate (Rimuovi dopo il test)
console.log("Controllo Password:", process.env.DB_PASSWORD ? "Caricata correttamente" : "NON TROVATA!");

const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: String(process.env.DB_PASSWORD), // Forziamo a stringa per evitare l'errore SASL
    port: process.env.DB_PORT,
});

const getBadgeStyle = (stato) => {
    switch (stato) {
        case 'PAGATO': return { backgroundColor: '#e8f5e9', color: '#2e7d32', padding: '4px 8px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold' };
        case 'PARZIALE': return { backgroundColor: '#fff3e0', color: '#ef6c00', padding: '4px 8px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold' };
        default: return { backgroundColor: '#ffebee', color: '#c62828', padding: '4px 8px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold' };
    }
};
const app = express();
app.use(cors());
app.use(express.json()); // Per leggere i dati JSON inviati da React

// Connessione al database


// --- ROTTA PER SALVARE UNA FATTURA ---
app.post('/api/fatture2', async (req, res) => {
    // Aggiungiamo cliente_id ai dati ricevuti
    const { numero_fattura, tipo_fattura, totale_lordo, righe, cliente_id } = req.body;

    try {
        await pool.query('BEGIN');

        // 1. Inserimento testata fattura (aggiunto cliente_id)
        const insertFattura = `
            INSERT INTO fatture (numero_fattura, tipo_fattura, totale_lordo, cliente_id)
            VALUES ($1, $2, $3, $4) RETURNING id`;
        const resFattura = await pool.query(insertFattura, [numero_fattura, tipo_fattura, totale_lordo, cliente_id]);
        const fatturaId = resFattura.rows[0].id;

        // 2. Inserimento delle righe
        for (const riga of righe) {
            await pool.query(
                'INSERT INTO righe_fattura (fattura_id, descrizione, quantita, prezzo_unitario) VALUES ($1, $2, $3, $4)',
                [fatturaId, riga.descrizione, riga.quantita, riga.prezzo_unitario]
            );
        }

        // 3. AGGIUNTA: Creiamo automaticamente la pendenza nel pannello pagamenti cliente
        await pool.query(
            `INSERT INTO pagamenti_clienti (cliente_id, importo_totale, descrizione, stato) 
             VALUES ($1, $2, $3, $4)`,
            [cliente_id, totale_lordo, `Fattura n. ${numero_fattura}`, 'Da pagare']
        );

        await pool.query('COMMIT');
        res.status(201).json({ message: "Fattura salvata e contabilizzata!", id: fatturaId });
    } catch (err) {
        await pool.query('ROLLBACK');
        console.error(err);
        res.status(500).send("Errore nel salvataggio fattura");
    }
});
// Recupera tutti i clienti
// Recupera tutti i clienti con lavori e pagamenti inclusi
app.get('/api/clienti', async (req, res) => {
    try {
        const query = `
        SELECT 
            c.*,
            (SELECT COALESCE(SUM(l.importo_preventivato), 0)::FLOAT FROM lavori_clienti l WHERE l.cliente_id = c.id) as totale_preventivato,
            (SELECT COALESCE(SUM(p.importo_versato), 0)::FLOAT FROM pagamenti_lavori p JOIN lavori_clienti l2 ON p.lavoro_id = l2.id WHERE l2.cliente_id = c.id) as totale_incassato,
            COALESCE(
                (
                    SELECT json_agg(f_data)
                    FROM (
                        SELECT 
                            f.*,
                            COALESCE(
                                (SELECT json_agg(r.*) FROM righe_fattura r WHERE r.fattura_id = f.id), 
                                '[]'
                            ) as righe,
                            -- Calcolo Imponibile
                            (SELECT COALESCE(SUM(r.quantita * r.prezzo_unitario), 0)::FLOAT 
                             FROM righe_fattura r WHERE r.fattura_id = f.id) as imponibile_totale,
                            
                            -- Calcolo IVA (Usiamo 100.0 per forzare i decimali)
                            (SELECT COALESCE(SUM(r.quantita * r.prezzo_unitario * (r.aliquota_iva / 100.0)), 0)::FLOAT 
                             FROM righe_fattura r WHERE r.fattura_id = f.id) as iva_totale,
                            
                            -- Calcolo Totale Lordo
                            (SELECT COALESCE(SUM(r.quantita * r.prezzo_unitario * (1 + r.aliquota_iva / 100.0)), 0)::FLOAT 
                             FROM righe_fattura r WHERE r.fattura_id = f.id) as totale_lordo
                        FROM fatture f
                        WHERE f.cliente_id = c.id
                        ORDER BY f.data_emissione DESC
                    ) f_data
                ), '[]'
            ) as fatture
        FROM clienti c
        ORDER BY c.nome ASC
        `;
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) {
        console.error("ERRORE SQL:", err);
        res.status(500).json({ error: "Errore nel caricamento dati" });
    }
});

// Aggiungi un nuovo cliente
app.post('/api/clienti', async (req, res) => {
    const { nome, p_iva, indirizzo, citta, email, codice_univoco } = req.body;
    try {
        const result = await pool.query(
            'INSERT INTO clienti (nome, p_iva, indirizzo, citta, email, codice_univoco) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
            [nome, p_iva, indirizzo, citta, email, codice_univoco]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).send("Errore nel salvataggio cliente");
    }
});
// --- MODIFICA CLIENTE (UPDATE) ---
app.put('/api/clienti/:id', async (req, res) => {
    const { id } = req.params;
    const { nome, telefono, email, indirizzo } = req.body;
    try {
        const result = await pool.query(
            'UPDATE clienti SET nome = $1, telefono = $2, email = $3, indirizzo = $4 WHERE id = $5 RETURNING *',
            [nome, telefono, email, indirizzo, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).send("Cliente non trovato");
        }

        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).send("Errore durante l'aggiornamento");
    }
});
// --- ROTTA PER IL DETTAGLIO CONTABILE DEL CLIENTE ---
app.get('/api/clienti/:id/scheda', async (req, res) => {
    const { id } = req.params;
    try {
        const query = `
            SELECT 
                l.*, 
                COALESCE(json_agg(p.*) FILTER (WHERE p.id IS NOT NULL), '[]') as versamenti
            FROM lavori_clienti l
            LEFT JOIN pagamenti_lavori p ON l.id = p.lavoro_id
            WHERE l.cliente_id = $1
            GROUP BY l.id
            ORDER BY l.data_inizio DESC
        `;
        const result = await pool.query(query, [id]);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).send("Errore nel recupero scheda");
    }
});
// --- 2. Crea un nuovo Lavoro ---
app.post('/api/lavori', async (req, res) => {
    const { cliente_id, descrizione, importo_preventivato, data_inizio } = req.body;
    try {
        const result = await pool.query(
            'INSERT INTO lavori_clienti (cliente_id, descrizione, importo_preventivato, data_inizio) VALUES ($1, $2, $3, $4) RETURNING *',
            [cliente_id, descrizione, importo_preventivato, data_inizio || new Date()]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).send(err.message);
    }
});
// Modifica Lavoro
app.put('/api/lavori/:id', async (req, res) => {
    const { id } = req.params;
    const { descrizione, importo_preventivato, data_inizio } = req.body;
    try {
        await pool.query(
            'UPDATE lavori_clienti SET descrizione=$1, importo_preventivato=$2, data_inizio=$3 WHERE id=$4',
            [descrizione, importo_preventivato, data_inizio, id]
        );
        res.send("Lavoro aggiornato");
    } catch (err) { res.status(500).send(err.message); }
});
// --- 3. Registra un Acconto per un lavoro ---
app.post('/api/pagamenti-lavori', async (req, res) => {
    const { lavoro_id, importo_versato, data_pagamento, note } = req.body;
    try {
        const result = await pool.query(
            'INSERT INTO pagamenti_lavori (lavoro_id, importo_versato, data_pagamento, note) VALUES ($1, $2, $3, $4) RETURNING *',
            [lavoro_id, importo_versato, data_pagamento || new Date(), note]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).send(err.message);
    }
});
app.delete('/api/lavori/:id', async (req, res) => {
    const { id } = req.params;
    try {
        await pool.query('DELETE FROM lavori_clienti WHERE id = $1', [id]);
        res.send("Lavoro eliminato con successo");
    } catch (err) {
        res.status(500).send(err.message);
    }
});
app.put('/api/pagamenti-lavori/:id', async (req, res) => {
    const { id } = req.params;
    const { importo_versato, note, data_pagamento, data_scadenza } = req.body;
    try {
        await pool.query(
            'UPDATE pagamenti_lavori SET importo_versato=$1, note=$2, data_pagamento=$3, data_scadenza=$4 WHERE id=$5',
            [importo_versato, note, data_pagamento, data_scadenza, id]
        );
        res.send("Acconto aggiornato");
    } catch (err) { res.status(500).send(err.message); }
});
app.delete('/api/pagamenti-lavori/:id', async (req, res) => {
    const { id } = req.params;
    try {
        await pool.query('DELETE FROM pagamenti_lavori WHERE id = $1', [id]);
        res.send("Acconto eliminato");
    } catch (err) {
        res.status(500).send(err.message);
    }
});







// --- ELIMINA CLIENTE (DELETE) ---
app.delete('/api/clienti/:id', async (req, res) => {
    const { id } = req.params;
    try {
        const result = await pool.query('DELETE FROM clienti WHERE id = $1', [id]);

        if (result.rowCount === 0) {
            return res.status(404).send("Cliente non trovato");
        }

        res.json({ message: "Cliente eliminato con successo" });
    } catch (err) {
        console.error(err);
        // Nota: PostgreSQL darà errore se provi a eliminare un cliente che ha fatture collegate
        res.status(500).send("Impossibile eliminare: il cliente potrebbe avere dati correlati.");
    }
});
// --- GET: Leggi tutti gli interventi ---
app.get('/api/interventi', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM interventi ORDER BY data DESC');
        res.json(result.rows);
    } catch (err) {
        res.status(500).send(err.message);
    }
});
// --- PUT: Aggiorna un intervento esistente ---
app.put('/api/interventi/:id', async (req, res) => {
    const { id } = req.params;
    const { cliente_id, cliente_nome, lavoro, stato, data } = req.body;
    try {
        const result = await pool.query(
            'UPDATE interventi SET cliente_id = $1, cliente_nome = $2, lavoro = $3, stato = $4, data = $5 WHERE id = $6 RETURNING *',
            [cliente_id, cliente_nome, lavoro, stato, data, id]
        );
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).send(err.message);
    }
});
// --- POST: Crea nuovo intervento ---
app.post('/api/interventi', async (req, res) => {
    const { cliente_id, cliente_nome, lavoro, stato, data } = req.body;
    try {
        const result = await pool.query(
            'INSERT INTO interventi (cliente_id, cliente_nome, lavoro, stato, data) VALUES ($1, $2, $3, $4, $5) RETURNING *',
            [cliente_id, cliente_nome, lavoro, stato, data]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).send(err.message);
    }
});

// --- DELETE: Elimina intervento ---
app.delete('/api/interventi/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM interventi WHERE id = $1', [req.params.id]);
        res.json({ message: "Intervento eliminato" });
    } catch (err) {
        res.status(500).send(err.message);
    }
});
// Recupera tutti i cantieri con i loro materiali e foto
app.get('/api/cantieri', async (req, res) => {
    try {
        // 1. Recuperiamo tutti i cantieri
        const cantieriRes = await pool.query('SELECT * FROM cantieri ORDER BY id DESC');
        const cantieri = cantieriRes.rows;

        // 2. Per ogni cantiere, recuperiamo materiali E foto
        for (let cantiere of cantieri) {

            // Recupero Materiali (quello che avevi già)
            const materialiRes = await pool.query(
                "SELECT id, nome, quantita, um, to_char(data, 'DD/MM/YYYY') as data FROM materiali_cantieri WHERE cantiere_id = $1",
                [cantiere.id]
            );
            cantiere.materiali = materialiRes.rows;

            // --- NUOVO: Recupero Foto ---
            const fotoRes = await pool.query(
                "SELECT id, url FROM foto_cantieri WHERE cantiere_id = $1 ORDER BY id DESC",
                [cantiere.id]
            );
            cantiere.foto = fotoRes.rows;
        }

        res.json(cantieri);
    } catch (err) {
        console.error(err);
        res.status(500).send("Errore nel caricamento dei cantieri");
    }
});
// Crea nuovo cantiere
app.post('/api/cantieri', async (req, res) => {
    const { nome, cliente_id, cliente_nome, indirizzo } = req.body;
    try {
        const result = await pool.query(
            'INSERT INTO cantieri (nome, cliente_id, cliente_nome, indirizzo, progresso) VALUES ($1, $2, $3, $4, $5) RETURNING *',
            [nome, cliente_id, cliente_nome, indirizzo, 0] // Inizializziamo il progresso a 0
        );
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).send(err.message);
    }
});
// --- ELIMINA CANTIERE ---
app.delete('/api/cantieri/:id', async (req, res) => {
    const { id } = req.params;
    try {
        // Recuperiamo tutte le foto del cantiere prima di eliminarlo
        const fotoRes = await pool.query('SELECT url FROM foto_cantieri WHERE cantiere_id = $1', [id]);

        // Eliminiamo ogni file fisico
        fotoRes.rows.forEach(foto => {
            const filename = foto.url.split('/').pop();
            const filePath = path.join(__dirname, 'uploads', filename);
            if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        });

        // Ora eliminiamo il cantiere (il CASCADE farà il resto nel DB)
        await pool.query('DELETE FROM cantieri WHERE id = $1', [id]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).send(err.message);
    }
});
// Registra lo scarico di un materiale in un cantiere
app.post('/api/cantieri/materiali', async (req, res) => {
    const { cantiere_id, articolo_id, nome_articolo, quantita, um } = req.body;
    try {
        const result = await pool.query(
            `INSERT INTO materiali_cantieri (cantiere_id, articolo_id, nome, quantita, um) 
             VALUES ($1, $2, $3, $4, $5) RETURNING *`,
            [cantiere_id, articolo_id, nome_articolo, quantita, um]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).send("Errore salvataggio materiale cantiere");
    }
});

// 2. AGGIORNA IL MAGAZZINO (Sottrazione quantità)
app.put('/api/articoli/:id/scarica', async (req, res) => {
    const { id } = req.params;
    const { quantita } = req.body; // La nuova quantità calcolata dal frontend
    try {
        await pool.query('UPDATE articoli SET quantita = $1 WHERE id = $2', [quantita, id]);
        res.send("Magazzino aggiornato");
    } catch (err) {
        res.status(500).send(err.message);
    }
});
// --- ELIMINA SINGOLO MATERIALE DA UN CANTIERE (RIPRISTINO) ---
app.delete('/api/cantieri/materiali/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM materiali_cantieri WHERE id = $1', [req.params.id]);
        res.json({ message: "Materiale rimosso dal registro cantiere" });
    } catch (err) {
        console.error(err);
        res.status(500).send("Errore durante la rimozione del materiale");
    }
});
// --- AGGIORNA SOLO IL PROGRESSO DEL CANTIERE ---
app.put('/api/cantieri/:id/progresso', async (req, res) => {
    const { id } = req.params;
    const { progresso } = req.body;
    try {
        const result = await pool.query(
            'UPDATE cantieri SET progresso = $1 WHERE id = $2 RETURNING *',
            [progresso, id]
        );
        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).send("Errore nell'aggiornamento del progresso");
    }
});
// --- Gestione Foto Cantiere ---
// Crea la cartella uploads se non esiste
const uploadDir = 'uploads';
if (!fs.existsSync(uploadDir)) { fs.mkdirSync(uploadDir); }

// Configurazione Multer per i nomi dei file
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/'),
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage });

// Rendi la cartella uploads accessibile pubblicamente tramite URL
app.use('/uploads', express.static('uploads'));

// --- ROTTA PER CARICARE FOTO ---
app.post('/api/cantieri/:id/foto', upload.single('foto'), async (req, res) => {
    const { id } = req.params;
    const fotoUrl = `http://localhost:5000/uploads/${req.file.filename}`;

    try {
        // Supponendo che tu abbia una tabella 'foto_cantieri' (consigliato)
        // o che tu stia usando un array di stringhe in una colonna di 'cantieri'
        await pool.query(
            'INSERT INTO foto_cantieri (cantiere_id, url) VALUES ($1, $2)',
            [id, fotoUrl]
        );
        res.json({ url: fotoUrl });
    } catch (err) {
        console.error(err);
        res.status(500).send("Errore nel salvataggio della foto");
    }
});
// Elimina una foto
app.delete('/api/foto/:id', async (req, res) => {
    const { id } = req.params;

    try {
        // 1. Cerchiamo l'URL della foto nel DB prima di cancellarla
        const fotoRes = await pool.query('SELECT url FROM foto_cantieri WHERE id = $1', [id]);

        if (fotoRes.rows.length > 0) {
            const fullUrl = fotoRes.rows[0].url; // Es: http://localhost:5000/uploads/12345.jpg

            // 2. Estraiamo solo il nome del file dal percorso
            const filename = fullUrl.split('/').pop();
            const filePath = path.join(__dirname, 'uploads', filename);

            // 3. Eliminiamo il file fisico dal disco
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
                console.log(`File rimosso: ${filename}`);
            }
        }

        // 4. Eliminiamo la riga dal database
        await pool.query('DELETE FROM foto_cantieri WHERE id = $1', [id]);

        res.json({ success: true, message: "Foto eliminata correttamente" });
    } catch (err) {
        console.error("Errore durante l'eliminazione:", err);
        res.status(500).send("Errore nel server");
    }
});

// --- ROTTE MAGAZZINO (ARTICOLI) ---

// 1. Leggi tutti gli articoli
app.get('/api/articoli', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM articoli ORDER BY nome ASC');
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).send("Errore nel recupero articoli");
    }
});

// 2. Crea un nuovo articolo
app.post('/api/articoli', async (req, res) => {
    // Aggiungiamo soglia_minima all'estrazione dei dati
    const { nome, codice, categoria, quantita, um, prezzo_unitario, posizione, soglia_minima } = req.body;

    try {
        const result = await pool.query(
            `INSERT INTO articoli (nome, codice, categoria, quantita, um, prezzo_unitario, posizione, soglia_minima) 
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) 
             RETURNING *`,
            [
                nome,
                codice || null, // Gestiamo il fatto che potrebbero essere vuoti
                categoria,
                quantita,
                um,
                prezzo_unitario,
                posizione || null,
                soglia_minima || 5 // Se non arriva, mettiamo 5 come default
            ]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error("Errore SQL dettagliato:", err.message);
        res.status(500).send("Errore nel salvataggio articolo: " + err.message);
    }
});

// 3. Modifica articolo completo (sovrascrive quella che avevi solo per la quantità)
app.put('/api/articoli/:id', async (req, res) => {
    const { id } = req.params;
    const { nome, codice, categoria, quantita, um, prezzo_unitario, posizione, soglia_minima } = req.body;

    try {
        const result = await pool.query(
            `UPDATE articoli 
             SET nome = $1, codice = $2, categoria = $3, quantita = $4, um = $5, 
                 prezzo_unitario = $6, posizione = $7, soglia_minima = $8
             WHERE id = $9 RETURNING *`,
            [nome, codice, categoria, quantita, um, prezzo_unitario, posizione, soglia_minima, id]
        );
        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).send("Errore nell'aggiornamento");
    }
});

// 4. Elimina articolo
app.delete('/api/articoli/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM articoli WHERE id = $1', [req.params.id]);
        res.json({ message: "Articolo eliminato" });
    } catch (err) {
        res.status(500).send("Errore nell'eliminazione: l'articolo potrebbe essere usato in un cantiere.");
    }
});
// --- ROTTA PER RECUPERARE LE FATTURE (CORRETTA PER PG) ---
app.get('/api/fatture', async (req, res) => {
    const { cliente_id } = req.query;

    try {
        // Query avanzata: aggrega le righe in un array JSON chiamato "righe"
        let query = `
            SELECT f.*, 
                   COALESCE(
                       json_agg(r ORDER BY r.id) FILTER (WHERE r.id IS NOT NULL), 
                       '[]'
                   ) as righe
            FROM fatture f
            LEFT JOIN righe_fattura r ON f.id = r.fattura_id
        `;

        let params = [];

        if (cliente_id) {
            query += " WHERE f.cliente_id = $1";
            params.push(cliente_id);
        }

        query += " GROUP BY f.id ORDER BY f.data_emissione DESC";

        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) {
        console.error("Errore nel recupero fatture aggregate:", err);
        res.status(500).json({ error: "Errore nel recupero delle fatture" });
    }
});
// --- BACKEND (index.js) ---
app.post('/api/fatture', async (req, res) => {
    const client = await pool.connect();
    try {
        const d = req.body;
        await client.query('BEGIN');

        // 1. Salvataggio Fattura
        const fatturaRes = await client.query(
            `INSERT INTO fatture (
                numero_fattura, data_emissione, tipo_fattura, cliente_id, 
                stato_pagamento, imponibile_totale, iva_totale, totale_lordo, note
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
            [d.numero_fattura, d.data_emissione, d.tipo_fattura, d.cliente_id,
            d.stato_pagamento, d.imponibile_totale, d.iva_totale, d.totale_lordo, d.note]
        );

        const fatturaId = fatturaRes.rows[0].id;

        // 2. Salvataggio Righe
        for (const riga of d.righe) {
            // Non serve calcolare tot_riga qui perché lo fa il DB
            await client.query(
                `INSERT INTO righe_fattura (
            fattura_id, 
            descrizione, 
            quantita, 
            prezzo_unitario, 
            aliquota_iva
        ) 
        VALUES ($1, $2, $3, $4, $5)`,
                [
                    fatturaId,
                    riga.descrizione,
                    riga.quantita,
                    riga.prezzo_unitario,
                    riga.aliquota_iva
                ]
            );
        }

        // Se avevi una query qui che puntava a "pagamenti_clienti", rimuovila!

        await client.query('COMMIT');
        res.json({ success: true, id: fatturaId });

    } catch (err) {
        await client.query('ROLLBACK');
        console.error("ERRORE DB:", err.message);
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});
// ROTTA PER AGGIORNARE UNA FATTURA ESISTENTE
app.put('/api/fatture/:id', async (req, res) => {
    const { id } = req.params;
    const d = req.body;
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // 1. Aggiorniamo la testata della fattura
        const updateFatturaQuery = `
            UPDATE fatture 
            SET numero_fattura = $1, 
                data_emissione = $2, 
                tipo_fattura = $3, 
                note = $4, 
                imponibile_totale = $5, 
                iva_totale = $6, 
                totale_lordo = $7,
                stato_pagamento = $8
            WHERE id = $9
        `;
        
        await client.query(updateFatturaQuery, [
            d.numero_fattura, 
            d.data_emissione, 
            d.tipo_fattura, 
            d.note, 
            d.imponibile_totale, 
            d.iva_totale, 
            d.totale_lordo, 
            d.stato_pagamento,
            id
        ]);

        // 2. Sostituiamo le righe: il metodo più pulito è cancellare le vecchie e inserire le nuove
        await client.query('DELETE FROM righe_fattura WHERE fattura_id = $1', [id]);

        for (const riga of d.righe) {
            // totale_riga non lo inseriamo perché è GENERATED nel DB, come abbiamo visto prima
            await client.query(
                `INSERT INTO righe_fattura (fattura_id, descrizione, quantita, prezzo_unitario, aliquota_iva) 
                 VALUES ($1, $2, $3, $4, $5)`,
                [id, riga.descrizione, riga.quantita, riga.prezzo_unitario, riga.aliquota_iva]
            );
        }

        await client.query('COMMIT');
        res.status(200).json({ success: true, message: "Fattura aggiornata con successo" });

    } catch (err) {
        await client.query('ROLLBACK');
        console.error("ERRORE DURANTE L'UPDATE:", err.message);
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});
app.delete('/api/fatture/:id', async (req, res) => {
    const { id } = req.params;
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // 1. Eliminiamo prima le righe (se non hai il CASCADE nel DB)
        await client.query('DELETE FROM righe_fattura WHERE fattura_id = $1', [id]);

        // 2. Eliminiamo la testata della fattura
        const result = await client.query('DELETE FROM fatture WHERE id = $1', [id]);

        if (result.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: "Fattura non trovata" });
        }

        await client.query('COMMIT');
        res.status(200).json({ success: true, message: "Fattura eliminata" });

    } catch (err) {
        await client.query('ROLLBACK');
        console.error("Errore durante la cancellazione:", err.message);
        res.status(500).json({ error: "Errore interno del server" });
    } finally {
        client.release();
    }
});


const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server in ascolto sulla porta ${PORT}`));