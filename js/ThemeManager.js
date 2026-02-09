/**
 * ThemeManager - Handles dark/light mode toggling
 */
class ThemeManager {
    constructor() {
        this.currentTheme = 'light';
        this.callbacks = [];
    }

    init() {
        const savedTheme = localStorage.getItem('theme') || 'light';
        this.setTheme(savedTheme);
    }

    setTheme(theme) {
        this.currentTheme = theme;
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
        
        // Notify all callbacks
        this.callbacks.forEach(cb => cb(theme === 'dark'));
    }

    toggle() {
        const newTheme = this.currentTheme === 'dark' ? 'light' : 'dark';
        this.setTheme(newTheme);
        return newTheme;
    }

    onThemeChange(callback) {
        this.callbacks.push(callback);
    }

    isDark() {
        return this.currentTheme === 'dark';
    }
}

export default ThemeManager;
