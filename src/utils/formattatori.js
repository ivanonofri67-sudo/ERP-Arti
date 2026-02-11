export const formatValuta = (valore) => {
    const numero = Number(valore || 0).toFixed(2);
    const [intero, decimali] = numero.split('.');
    const interoFormattato = intero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return `€ ${interoFormattato},${decimali}`;
};
export const getBadgeFatturaStyle = (tipo) => {
    const colori = {
        'FATTURA': { bg: '#e3f2fd', text: '#1976d2' },
        'PROFORMA': { bg: '#f3e5f5', text: '#7b1fa2' },
        'NOTA_CREDITO': { bg: '#ffebee', text: '#c62828' }
    };

    const stile = colori[tipo] || { bg: '#eee', text: '#666' };

    return {
        padding: '4px 8px',
        borderRadius: '4px',
        fontSize: '0.75rem',
        fontWeight: 'bold',
        background: stile.bg,
        color: stile.text,
        border: `1px solid ${stile.text}`
    };
};
export const getBadgeStyle = (stato) => {
    switch (stato?.toUpperCase()) {
        case 'PAGATO':
            return { 
                backgroundColor: '#e8f5e9', 
                color: '#2e7d32', 
                padding: '4px 10px', 
                borderRadius: '20px', 
                fontSize: '0.75rem', 
                fontWeight: 'bold',
                border: '1px solid #c8e6c9'
            };
        case 'PARZIALE':
            return { 
                backgroundColor: '#fff3e0', 
                color: '#ef6c00', 
                padding: '4px 10px', 
                borderRadius: '20px', 
                fontSize: '0.75rem', 
                fontWeight: 'bold',
                border: '1px solid #ffe0b2'
            };
        case 'NON PAGATO':
        case 'SCADUTA':
            return { 
                backgroundColor: '#ffebee', 
                color: '#c62828', 
                padding: '4px 10px', 
                borderRadius: '20px', 
                fontSize: '0.75rem', 
                fontWeight: 'bold',
                border: '1px solid #ffcdd2'
            };
        default:
            return { 
                backgroundColor: '#f5f5f5', 
                color: '#616161', 
                padding: '4px 10px', 
                borderRadius: '20px', 
                fontSize: '0.75rem', 
                fontWeight: 'bold' 
            };
    }
};