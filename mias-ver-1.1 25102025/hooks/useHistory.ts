import { useState, useEffect } from 'react';
import type { HistoryItem } from '../types';
import { createImageThumbnail, createDataUrlThumbnail } from '../utils';

export const useHistory = () => {
    const [history, setHistory] = useState<HistoryItem[]>([]);

    // Load history from localStorage on initial render
    useEffect(() => {
        try {
            const savedHistory = localStorage.getItem('mias-history');
            if (savedHistory) {
                setHistory(JSON.parse(savedHistory));
            }
        } catch (error) {
            console.error("Failed to load history from localStorage:", error);
            localStorage.removeItem('mias-history');
        }
    }, []);

    // Save history to localStorage whenever it changes, and manage size.
    useEffect(() => {
        const MAX_HISTORY_SIZE_MB = 9.5; // Set to 9.5MB as a safe limit (some browsers have 10MB)
        const MAX_HISTORY_SIZE_BYTES = MAX_HISTORY_SIZE_MB * 1024 * 1024;

        if (history.length === 0) {
            localStorage.removeItem('mias-history');
            return;
        }

        let historyToSave = [...history];
        let historyString = JSON.stringify(historyToSave);
        
        // Using Blob size is more accurate than string length
        let historySize = new Blob([historyString]).size; 

        // If size exceeds the limit, remove older items until it's under the limit.
        if (historySize > MAX_HISTORY_SIZE_BYTES) {
            console.warn(`History size (${(historySize / 1024 / 1024).toFixed(2)}MB) exceeds limit. Trimming older items.`);
            while (historySize > MAX_HISTORY_SIZE_BYTES && historyToSave.length > 1) {
                historyToSave.pop(); // Remove the oldest item (which is at the end of the array)
                historyString = JSON.stringify(historyToSave);
                historySize = new Blob([historyString]).size;
            }
            console.log(`History trimmed to ${historyToSave.length} items, new size: ${(historySize / 1024 / 1024).toFixed(2)}MB`);
        }

        try {
            localStorage.setItem('mias-history', historyString);
            // If the history was trimmed, we must update the state to reflect that.
            // This prevents an inconsistent state between what's rendered and what's stored.
            if (historyToSave.length < history.length) {
                setHistory(historyToSave);
            }
        } catch (error) {
            console.error("Failed to save history to localStorage:", error);
            // If it fails even after trimming (e.g., one item is too large), clear history as a last resort.
            if (error instanceof DOMException && error.name === 'QuotaExceededError') {
                console.warn("LocalStorage quota exceeded even after trimming. Clearing history to recover.");
                setHistory([]);
                localStorage.removeItem('mias-history');
            }
        }
    }, [history]);
    
    const addHistoryItem = async (item: Omit<HistoryItem, 'id'>) => {
        // Define a consistent, high-quality size for history images to prevent storage errors
        const HISTORY_IMAGE_WIDTH = 512;

        // Create a deep copy to avoid mutating the original item passed from the app state
        const itemForHistory = JSON.parse(JSON.stringify(item));

        try {
            // Compress all images in the history item to save space
            if (itemForHistory.sourceImage) {
                itemForHistory.sourceImage = await createImageThumbnail(itemForHistory.sourceImage, HISTORY_IMAGE_WIDTH);
            }
            if (itemForHistory.sourceImage2) {
                itemForHistory.sourceImage2 = await createImageThumbnail(itemForHistory.sourceImage2, HISTORY_IMAGE_WIDTH);
            }
            if (itemForHistory.referenceImage) {
                itemForHistory.referenceImage = await createImageThumbnail(itemForHistory.referenceImage, HISTORY_IMAGE_WIDTH);
            }

            if (itemForHistory.generatedImages && itemForHistory.generatedImages.length > 0) {
                itemForHistory.generatedImages = await Promise.all(
                    itemForHistory.generatedImages.map((imgDataUrl: string) => createDataUrlThumbnail(imgDataUrl, HISTORY_IMAGE_WIDTH))
                );
            }
        } catch (error) {
            console.error("Failed to create thumbnails for history item, saving originals:", error);
            // If thumbnailing fails, we proceed with the original images. The size-trimming logic will be the last resort.
        }

        const newHistoryItem: HistoryItem = { 
            ...itemForHistory, 
            id: Date.now().toString()
        };

        setHistory(prev => [newHistoryItem, ...prev]);
    };


    const clearHistory = () => {
        if (window.confirm("Bạn có chắc muốn xóa toàn bộ lịch sử không?")) {
            setHistory([]);
        }
    };
    
    return { history, addHistoryItem, clearHistory, setHistory };
};