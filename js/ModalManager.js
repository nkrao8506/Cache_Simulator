/**
 * ModalManager - Handles help and benchmark modals
 */
import { HELP_CONTENT } from './config.js';

class ModalManager {
    constructor() {
        this.modals = {
            benchmark: document.getElementById('benchmark-modal'),
            help: document.getElementById('help-modal')
        };
        
        this.elements = {
            helpTitle: document.getElementById('help-title'),
            helpContent: document.getElementById('help-content')
        };
        
        this.initEventListeners();
    }

    initEventListeners() {
        // Close buttons
        document.querySelectorAll('.modal-close').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.target.closest('.modal').style.display = 'none';
            });
        });

        // Click outside to close
        window.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                e.target.style.display = 'none';
            }
        });

        // Help icons
        document.querySelectorAll('.help-icon').forEach(icon => {
            icon.addEventListener('click', () => this.showHelp(icon.dataset.help));
        });
    }

    showHelp(topic) {
        const content = HELP_CONTENT[topic] || '<p>No help available.</p>';
        this.elements.helpTitle.textContent = topic.charAt(0).toUpperCase() + topic.slice(1);
        this.elements.helpContent.innerHTML = content;
        this.modals.help.style.display = 'flex';
    }

    showBenchmark() {
        this.modals.benchmark.style.display = 'flex';
    }

    hideAll() {
        Object.values(this.modals).forEach(modal => {
            if (modal) modal.style.display = 'none';
        });
    }
}

export default ModalManager;
