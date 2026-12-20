// errorHandler.js
// Global runtime error dialog styled in the Astronomical Almanac system.

(function initGlobalErrorHandler() {
    if (window._cosmosErrorHandlerInitialized) return;
    window._cosmosErrorHandlerInitialized = true;

    const style = document.createElement('style');
    style.innerHTML = `
        #cosmos-error-modal {
            position: fixed;
            inset: 0;
            z-index: 999999;
            display: flex;
            justify-content: center;
            align-items: center;
            background: rgba(10, 10, 12, 0.9);
            opacity: 0;
            visibility: hidden;
            transition: opacity 0.2s ease, visibility 0.2s ease;
        }

        #cosmos-error-modal.visible {
            opacity: 1;
            visibility: visible;
        }

        .cosmos-error-card {
            background: #111115;
            border: 1px solid #3f3f46;
            border-radius: 3px;
            padding: 2rem;
            max-width: 520px;
            width: 90%;
            text-align: left;
        }

        .cosmos-error-code {
            font-family: 'IBM Plex Mono', monospace;
            font-size: 0.72rem;
            letter-spacing: 0.12em;
            text-transform: uppercase;
            color: #ef4444;
            margin-bottom: 0.75rem;
            display: block;
        }

        .cosmos-error-card h2 {
            font-family: 'Newsreader', Georgia, serif;
            color: #f4f4f5;
            margin: 0 0 0.75rem 0;
            font-size: 1.75rem;
            font-weight: 500;
        }

        .cosmos-error-card p {
            font-family: 'IBM Plex Sans', sans-serif;
            color: #a1a1aa;
            line-height: 1.6;
            margin: 0 0 1.5rem 0;
            font-size: 0.95rem;
        }

        .cosmos-error-details {
            background: #0a0a0c;
            border: 1px solid #27272e;
            border-radius: 2px;
            padding: 0.85rem;
            color: #fca5a5;
            font-family: 'IBM Plex Mono', monospace;
            font-size: 0.78rem;
            text-align: left;
            overflow-x: auto;
            margin-bottom: 1.5rem;
            display: none;
            max-height: 160px;
            overflow-y: auto;
            white-space: pre-wrap;
        }

        .cosmos-error-actions {
            display: flex;
            gap: 0.75rem;
            justify-content: flex-end;
        }

        .btn-cosmos-error-primary,
        .btn-cosmos-error-secondary {
            padding: 0.6rem 1.1rem;
            border-radius: 3px;
            font-family: 'IBM Plex Mono', monospace;
            font-size: 0.75rem;
            font-weight: 500;
            letter-spacing: 0.06em;
            text-transform: uppercase;
            cursor: pointer;
            transition: border-color 0.15s ease, background-color 0.15s ease;
        }

        .btn-cosmos-error-primary {
            background: #e09f3e;
            color: #0a0a0c;
            border: 1px solid #e09f3e;
        }

        .btn-cosmos-error-primary:hover {
            background: #eab052;
        }

        .btn-cosmos-error-secondary {
            background: transparent;
            color: #f4f4f5;
            border: 1px solid #3f3f46;
        }

        .btn-cosmos-error-secondary:hover {
            border-color: #e09f3e;
            color: #e09f3e;
        }
    `;
    document.head.appendChild(style);

    function injectModal() {
        if (document.getElementById('cosmos-error-modal')) return;
        if (!document.body) return;

        const modal = document.createElement('div');
        modal.id = 'cosmos-error-modal';
        modal.innerHTML = `
            <div class="cosmos-error-card">
                <span class="cosmos-error-code">Runtime Error</span>
                <h2>Script Execution Interrupted</h2>
                <p>An unhandled error occurred while rendering this page. Inspect the trace below or reload to reinitialize.</p>
                <div id="cosmos-error-details" class="cosmos-error-details"></div>
                <div class="cosmos-error-actions">
                    <button class="btn-cosmos-error-secondary" id="cosmos-btn-details">View Trace</button>
                    <button class="btn-cosmos-error-primary" id="cosmos-btn-reload">Reload Page</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        document.getElementById('cosmos-btn-reload').addEventListener('click', () => {
            window.location.reload();
        });

        const detailsBtn = document.getElementById('cosmos-btn-details');
        const detailsDiv = document.getElementById('cosmos-error-details');
        detailsBtn.addEventListener('click', () => {
            if (detailsDiv.style.display === 'block') {
                detailsDiv.style.display = 'none';
                detailsBtn.textContent = 'View Trace';
            } else {
                detailsDiv.style.display = 'block';
                detailsBtn.textContent = 'Hide Trace';
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', injectModal);
    } else {
        injectModal();
    }

    function showErrorModal(message, source, lineno, colno, error) {
        if (document.readyState !== 'loading') {
            injectModal();
        }

        const modal = document.getElementById('cosmos-error-modal');
        if (!modal) {
            setTimeout(() => showErrorModal(message, source, lineno, colno, error), 100);
            return false;
        }

        const detailsDiv = document.getElementById('cosmos-error-details');
        const errDetails = error ? error.stack : 'N/A';
        detailsDiv.innerText = `Error: ${message}\nSource: ${source}:${lineno}:${colno}\nTrace: ${errDetails}`;

        modal.classList.add('visible');
        return false;
    }

    window.addEventListener('error', function(event) {
        if (typeof event.message === 'string' && event.message.includes('ResizeObserver loop')) {
            return;
        }
        showErrorModal(event.message, event.filename, event.lineno, event.colno, event.error);
    });

    window.addEventListener('unhandledrejection', function(event) {
        showErrorModal(event.reason, 'Promise Rejection', 0, 0, event.reason);
    });

    window.triggerCosmosError = function() {
        throw new Error("Simulated runtime error for diagnostic check.");
    };
})();
