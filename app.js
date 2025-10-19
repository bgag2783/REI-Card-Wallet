document.addEventListener('DOMContentLoaded', () => {
    // --- PWA Service Worker Registration ---
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/service-worker.js')
            .then(reg => console.log('Service Worker registered successfully'))
            .catch(err => console.error('Service Worker registration failed:', err));
    }

    // --- DOM Elements ---
    const cardList = document.getElementById('cardList');
    const totalBalanceEl = document.getElementById('totalBalance');
    const addCardBtn = document.getElementById('addCardBtn');
    const editFromBarcodeBtn = document.getElementById('editFromBarcodeBtn');
    const cardModal=document.getElementById("cardModal"),barcodeModal=document.getElementById("barcodeModal"),qrModal=document.getElementById("qrModal"),qrScannerModal=document.getElementById("qrScannerModal"),cardForm=document.getElementById("cardForm"),noCardsMessage=document.getElementById("noCardsMessage"),importFromQRBtn=document.getElementById("importFromQR");

    let html5QrCodeScanner = null;
    let currentCardIdForBarcode = null;

    // --- Data Functions ---
    const getCards = () => JSON.parse(localStorage.getItem('giftCards')) || [];
    const saveCards = (cards) => {
        localStorage.setItem('giftCards', JSON.stringify(cards));
        renderCards();
    };

    // --- UI Functions ---
    const renderCards = () => {
        let cards = getCards();
        let activeTotal = 0;

        cards.sort((a, b) => {
            if (a.active !== b.active) return a.active ? -1 : 1;
            return (a.createdAt || 0) - (b.createdAt || 0);
        });

        cardList.innerHTML = '';
        noCardsMessage.style.display = cards.length === 0 ? 'block' : 'none';
        
        cards.forEach(card => {
            if (card.active) {
                activeTotal += parseFloat(card.amount);
            }

            const cardElement = document.createElement('div');
            cardElement.className = `card ${!card.active ? 'inactive' : ''}`;
            cardElement.dataset.id = card.id;
            
            // MODIFIED: Added "Export" button and new .button-group div
            cardElement.innerHTML = `
                <div class="card-info">
                    REI Card ...${card.number.slice(-4)}
                    <div class="card-date">
                        Added: ${card.createdAt ? new Date(card.createdAt).toLocaleDateString() : 'N/A'}
                    </div>
                </div>
                <div class="card-actions">
                    <span>$${parseFloat(card.amount).toFixed(2)}</span>
                    <div class="button-group">
                        <button class="check-btn" data-id="${card.id}">Check</button>
                        <button class="export-btn" data-id="${card.id}">Export</button>
                        <button class="edit-btn" data-id="${card.id}">Edit</button>
                        <button class="delete-btn" data-id="${card.id}">Delete</button>
                    </div>
                </div>
            `;
            cardList.appendChild(cardElement);
        });

        totalBalanceEl.textContent = `$${activeTotal.toFixed(2)}`;
    };

    const openModal = (modal) => modal.style.display = 'block';
    const closeModal = (modal) => {
        modal.style.display = 'none';
        if (modal.id === 'barcodeModal') {
            currentCardIdForBarcode = null;
        }
    };

    // --- Event Listeners ---
    addCardBtn.addEventListener('click', () => {
        cardForm.reset();
        document.getElementById('cardId').value = '';
        document.getElementById('modalTitle').textContent = 'Add Gift Card';
        openModal(cardModal);
    });

    cardForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const id = document.getElementById('cardId').value;
        let cards = getCards();
        const cardData = {
            number: document.getElementById('cardNumber').value.trim(),
            pin: document.getElementById('cardPin').value.trim(),
            amount: parseFloat(document.getElementById('cardAmount').value) || 0
        };

        if (id) { // Editing
            cards = cards.map(card => card.id === id ? { ...card, ...cardData, active: cardData.amount > 0 } : card);
        } else { // Adding
            cards.push({ ...cardData, id: Date.now().toString(), createdAt: Date.now(), active: cardData.amount > 0 });
        }
        
        saveCards(cards);
        closeModal(cardModal);
    });

    cardList.addEventListener('click', (e) => {
        const target = e.target;
        const cardElement = target.closest('.card');
        if (!cardElement) return;

        const cardId = cardElement.dataset.id;
        const card = getCards().find(c => c.id === cardId);
        if (!card) return;

        const actionButton = target.closest('button');
        if (actionButton) {
            e.stopPropagation();
            
            if (actionButton.classList.contains('delete-btn')) {
                if (confirm('Are you sure you want to permanently delete this card?')) {
                    saveCards(getCards().filter(c => c.id !== cardId));
                }
            } else if (actionButton.classList.contains('edit-btn')) {
                document.getElementById('modalTitle').textContent = 'Edit Gift Card';
                document.getElementById('cardId').value = card.id;
                document.getElementById('cardNumber').value = card.number;
                document.getElementById('cardPin').value = card.pin;
                document.getElementById('cardAmount').value = card.amount;
                openModal(cardModal);
            } else if (actionButton.classList.contains('check-btn')) {
                alert(`Card Number (${card.number}) copied to clipboard. Paste it on the REI page.`);
                navigator.clipboard.writeText(card.number);
                window.open('https://www.rei.com/gift-card/balance', '_blank');
            } else if (actionButton.classList.contains('export-btn')) {
                // RESTORED: Export button logic
                const dataToExport = JSON.stringify([card]);
                const qrCodeElement = document.getElementById('qrcode');
                qrCodeElement.innerHTML = '';
                new QRCode(qrCodeElement, { text: dataToExport, width: 256, height: 256 });
                openModal(qrModal);
            }
        } else { // Click on card body
            currentCardIdForBarcode = card.id;
            JsBarcode("#barcode", card.number, { format: "CODE128", width: 2.5, height: 80, displayValue: false });
            document.getElementById('barcodeNumber').textContent = card.number;
            document.getElementById('barcodePin').textContent = card.pin;
            openModal(barcodeModal);
        }
    });

    editFromBarcodeBtn.addEventListener('click', () => {
        if (!currentCardIdForBarcode) return;
        const card = getCards().find(c => c.id === currentCardIdForBarcode);
        if (card) {
            closeModal(barcodeModal);
            document.getElementById('modalTitle').textContent = 'Update Card Amount';
            document.getElementById('cardId').value = card.id;
            document.getElementById('cardNumber').value = card.number;
            document.getElementById('cardPin').value = card.pin;
            document.getElementById('cardAmount').value = card.amount;
            openModal(cardModal);
        }
    });

    // --- (QR Code and other modal logic remains the same) ---
    const onScanSuccess=(t,e)=>{html5QrCodeScanner.stop().then(()=>{closeModal(qrScannerModal);try{const e=JSON.parse(t);if(!Array.isArray(e))throw new Error("Invalid data format.");const r=getCards(),o=new Set(r.map(t=>t.number)),c=e.filter(t=>t.number&&t.pin&&t.amount&&!o.has(t.number));c.length>0?(saveCards([...r,...c]),alert(`${c.length} new card(s) imported successfully!`)):alert("No new cards to import. The card(s) may already exist in your wallet.")}catch(t){console.error("QR Code Error:",t),alert("Failed to import card. The QR code is invalid or contains improperly formatted data.")}})},onScanFailure=t=>{};importFromQRBtn.addEventListener("click",()=>{closeModal(cardModal),openModal(qrScannerModal),html5QrCodeScanner=new Html5Qrcode("reader"),html5QrCodeScanner.start({facingMode:"environment"},{fps:10,qrbox:{width:250,height:250}},onScanSuccess,onScanFailure).catch(t=>{console.error("Unable to start scanning.",t),alert("Error: Could not start camera. Please grant camera permissions."),closeModal(qrScannerModal)})});document.querySelectorAll(".modal .close-btn").forEach(t=>{t.addEventListener("click",()=>{const e=t.closest(".modal");"qrScannerModal"===e.id&&html5QrCodeScanner&&html5QrCodeScanner.stop().catch(t=>console.error("Failed to stop scanner.",t)),closeModal(e)})}),window.addEventListener("click",t=>{t.target.classList.contains("modal")&&("qrScannerModal"===t.target.id&&html5QrCodeScanner&&html5QrCodeScanner.stop().catch(t=>console.error("Failed to stop scanner.",t)),closeModal(t.target))});

    // --- Initial Load ---
    renderCards();
});