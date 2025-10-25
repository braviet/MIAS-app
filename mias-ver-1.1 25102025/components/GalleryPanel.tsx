import React from 'react';
import { Icon } from './icons';
import type { ActiveTab, SourceImage, ObjectTransform } from '../types';
import { ImageEditor } from './ImageEditor';
import { BrushEditor } from './BrushEditor';
import { AreaSelector } from './ArrowEditor';
import { InteractiveCanvas } from './InteractiveCanvas';
import { sourceImageToDataUrl } from '../utils';

interface GalleryPanelProps {
    isLoading: boolean;
    loadingMessage: string;
    imageCount: number;
    activeTab: ActiveTab;
    generatedVideoUrl: string | null;
    generatedImages: string[];
    generatedPrompts: string | null;
    selectedImage: string | null;
    lastUsedPrompt: string;
    sourceImage: SourceImage | null;
    sourceImage2: SourceImage | null;
    isSelectingArea: boolean;
    isEditingMask: boolean;
    editTool: 'lasso' | 'brush';
    brushSize: number;
    galleryLayout: 'single' | 'grid';
    error: string | null;
    isAutomationRunning: boolean;
    automationProgress: { current: number; total: number; };
    setSelectedImage: (image: string) => void;
    setMaskImage: (mask: SourceImage | null) => void;
    onAreaSelected: (annotatedImage: SourceImage | null) => void;
    setIsFullscreen: (isFullscreen: boolean) => void;
    handleStartEditing: (imageUrl: string) => void;
    handleSetSourceAndSwitchToCameraAngle: (imageUrl: string) => void;
    handleSetSourceAndSwitchToPromptGen: (imageUrl: string) => void;
    handleUpscaleImage: (imageUrl: string, targetResolution: '2K' | '4K' | '8K') => void;
    copyToClipboard: (text: string) => void;
    areaSelectorRef: React.RefObject<{ clear: () => void }>;
    lassoEditorRef: React.RefObject<{ clear: () => void }>;
    brushEditorRef: React.RefObject<{ clear: () => void }>;
    canvaObjects: SourceImage[];
    canvaObjectTransforms: ObjectTransform[];
    setCanvaObjectTransforms: React.Dispatch<React.SetStateAction<ObjectTransform[]>>;
    selectedCanvaObjectIndex: number | null;
    setSelectedCanvaObjectIndex: React.Dispatch<React.SetStateAction<number | null>>;
    isCanvaLayoutLocked: boolean;
    setGalleryLayout: (layout: 'single' | 'grid') => void;
    setError: (error: string | null) => void;
    handleVirtualTourMove: (direction: 'lên' | 'xuống' | 'trái' | 'phải' | 'zoom in' | 'zoom out') => void;
    handleGenerateFromArchitecturalPrompt: (prompt: string) => void;
}

const ErrorState: React.FC<{ message: string; onDismiss: () => void }> = ({ message, onDismiss }) => {
    // Split the message into parts: text and potential links
    const messageParts = message.split(/(https?:\/\/[^\s]+)/g);

    return (
        <div className="h-full flex flex-col items-center justify-center text-center p-4 bg-red-900/20 border border-red-500/30 rounded-lg">
            <Icon name="x-circle" className="w-16 h-16 mb-4 text-red-400" />
            <h3 className="text-xl font-semibold text-red-300">Đã xảy ra lỗi</h3>
            <div className="mt-2 text-sm text-red-300/90 max-w-lg whitespace-pre-wrap">
                {messageParts.map((part, index) =>
                    part.startsWith('http') ? (
                        <a key={index} href={part} target="_blank" rel="noopener noreferrer" className="text-orange-400 underline hover:text-orange-300">
                            {part}
                        </a>
                    ) : (
                        <span key={index}>{part}</span>
                    )
                )}
            </div>
            <button
                onClick={onDismiss}
                className="mt-6 bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-6 rounded-md transition-colors"
            >
                Đã hiểu
            </button>
        </div>
    );
};

const PromptDisplay: React.FC<{ promptsText: string; copyToClipboard: (text: string) => void; onGenerate: (prompt: string) => void; }> = ({ promptsText, copyToClipboard, onGenerate }) => {
    const lines = promptsText.split('\n').filter(line => line.trim() !== '');
    const sections: { title: string, prompts: string[] }[] = [];
    let currentSection: { title: string, prompts: string[] } | null = null;

    lines.forEach(line => {
        if (line.includes('(') && line.includes(')')) {
            if (currentSection) {
                sections.push(currentSection);
            }
            currentSection = { title: line.trim(), prompts: [] };
        } else if (currentSection) {
            currentSection.prompts.push(line.trim());
        }
    });
    if (currentSection) {
        sections.push(currentSection);
    }

    return (
        <div className="space-y-6 text-slate-300 p-1 sm:p-2 h-full overflow-y-auto">
            {sections.map((section, index) => (
                <div key={index}>
                    <h3 className="font-bold text-lg text-slate-100 mb-3">{section.title}</h3>
                    <div className="space-y-2">
                        {section.prompts.map((prompt, pIndex) => (
                            <div key={pIndex} className="flex items-center justify-between bg-slate-900/70 p-3 rounded-md border border-slate-700/50 group">
                                <p className="text-sm pr-4 flex-grow">{prompt}</p>
                                <div className="flex items-center flex-shrink-0 space-x-2">
                                    <button 
                                        onClick={() => onGenerate(prompt)}
                                        title="Tạo ảnh từ promt này"
                                        className="flex items-center gap-1.5 text-slate-300 hover:text-white bg-slate-700/50 hover:bg-orange-600 px-2 py-1.5 rounded-md transition-all text-xs opacity-50 group-hover:opacity-100"
                                    >
                                        <Icon name="camera" className="w-4 h-4" />
                                        <span>Tạo ảnh</span>
                                    </button>
                                    <button 
                                        onClick={() => copyToClipboard(prompt)} 
                                        title="Copy promt"
                                        className="text-slate-400 hover:text-orange-400 opacity-50 group-hover:opacity-100 transition-opacity p-1.5"
                                    >
                                        <Icon name="clipboard" className="w-5 h-5" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
};

const ImageActions: React.FC<{
    imageUrl: string;
    isGrid: boolean;
    setIsFullscreen: (isFullscreen: boolean) => void;
    handleStartEditing: (imageUrl: string) => void;
    handleSetSourceAndSwitchToCameraAngle: (imageUrl: string) => void;
    handleSetSourceAndSwitchToPromptGen: (imageUrl: string) => void;
}> = ({ imageUrl, isGrid, setIsFullscreen, handleStartEditing, handleSetSourceAndSwitchToCameraAngle, handleSetSourceAndSwitchToPromptGen }) => {
    const handleDownload = () => {
        const link = document.createElement('a');
        link.href = imageUrl;
        link.download = `mias-${Date.now()}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const actions = [
        { label: 'Phóng To', icon: 'arrows-pointing-out', action: () => setIsFullscreen(true), showInGrid: true },
        { label: 'Sửa', icon: 'pencil-swoosh', action: () => handleStartEditing(imageUrl), showInGrid: true },
        { label: 'Tạo Prompt', icon: 'sparkles', action: () => handleSetSourceAndSwitchToPromptGen(imageUrl), showInGrid: true },
        { label: 'Góc Chụp', icon: 'camera', action: () => handleSetSourceAndSwitchToCameraAngle(imageUrl), showInGrid: false },
        { label: 'Tải', icon: 'download', action: handleDownload, showInGrid: true },
    ];

    return (
        <div className={isGrid 
            ? 'absolute inset-0 bg-black/70 flex items-center justify-center gap-3 opacity-0 group-hover:opacity-100 transition-opacity duration-300'
            : 'absolute top-4 right-4 flex flex-col gap-3 z-10'
        }>
            {actions.filter(a => !isGrid || a.showInGrid).map(({ label, icon, action }) => (
                <button
                    key={label}
                    onClick={(e) => {
                        e.stopPropagation();
                        action();
                    }}
                    title={label}
                    className={`flex items-center justify-center gap-2 rounded-lg transition-colors duration-200
                        ${isGrid 
                            ? 'bg-slate-700/80 hover:bg-orange-600/90 text-white w-10 h-10' 
                            : 'bg-slate-800/80 hover:bg-slate-700/90 text-slate-200 px-4 py-2 text-sm'
                        }`}
                >
                    <Icon name={icon as string} className="w-5 h-5" />
                    {!isGrid && <span>{label}</span>}
                </button>
            ))}
        </div>
    );
};

const VirtualTourPanel: React.FC<{
    sourceImage: SourceImage;
    handleVirtualTourMove: (direction: 'lên' | 'xuống' | 'trái' | 'phải' | 'zoom in' | 'zoom out') => void;
}> = ({ sourceImage, handleVirtualTourMove }) => {
    return (
        <div className="relative w-full h-full flex items-center justify-center bg-black/30 p-2 rounded-lg">
            <img src={sourceImageToDataUrl(sourceImage)} alt="Virtual Tour View" className="max-w-full max-h-full object-contain rounded-lg" />
            <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 gap-2 p-4 pointer-events-none">
                <div />
                <button onClick={() => handleVirtualTourMove('lên')} title="Move Up" className="pointer-events-auto flex items-center justify-center bg-slate-800/80 hover:bg-slate-700/90 rounded-full h-12 w-12 mx-auto place-self-center transition-colors"><Icon name="arrow-up-tray" className="w-6 h-6 rotate-180" /></button>
                <div />
                <button onClick={() => handleVirtualTourMove('trái')} title="Move Left" className="pointer-events-auto flex items-center justify-center bg-slate-800/80 hover:bg-slate-700/90 rounded-full h-12 w-12 my-auto place-self-center transition-colors"><Icon name="arrow-uturn-left" className="w-6 h-6" /></button>
                <div />
                <button onClick={() => handleVirtualTourMove('phải')} title="Move Right" className="pointer-events-auto flex items-center justify-center bg-slate-800/80 hover:bg-slate-700/90 rounded-full h-12 w-12 my-auto place-self-center transition-colors"><Icon name="arrow-uturn-left" className="w-6 h-6 rotate-180 scale-x-[-1]" /></button>
                <div />
                <button onClick={() => handleVirtualTourMove('xuống')} title="Move Down" className="pointer-events-auto flex items-center justify-center bg-slate-800/80 hover:bg-slate-700/90 rounded-full h-12 w-12 mx-auto place-self-center transition-colors"><Icon name="arrow-up-tray" className="w-6 h-6" /></button>
                <div className="col-span-3 place-self-end flex gap-2 pointer-events-auto">
                    <button onClick={() => handleVirtualTourMove('zoom in')} title="Zoom In" className="flex items-center justify-center bg-slate-800/80 hover:bg-slate-700/90 rounded-full h-12 w-12 transition-colors"><Icon name="magnifying-glass-plus" className="w-6 h-6" /></button>
                    <button onClick={() => handleVirtualTourMove('zoom out')} title="Zoom Out" className="flex items-center justify-center bg-slate-800/80 hover:bg-slate-700/90 rounded-full h-12 w-12 transition-colors"><Icon name="magnifying-glass-plus" className="w-6 h-6" /></button>
                </div>
            </div>
        </div>
    );
};

export const GalleryPanel: React.FC<GalleryPanelProps> = (props) => {
    const { 
        isLoading, loadingMessage, imageCount, activeTab, generatedVideoUrl, generatedImages, generatedPrompts, selectedImage, 
        sourceImage, isSelectingArea, isEditingMask, editTool, brushSize, galleryLayout, error,
        isAutomationRunning, automationProgress,
        setSelectedImage, setMaskImage, onAreaSelected,
        canvaObjects, canvaObjectTransforms, setCanvaObjectTransforms,
        selectedCanvaObjectIndex, setSelectedCanvaObjectIndex, isCanvaLayoutLocked, setGalleryLayout, setError, handleVirtualTourMove
    } = props;
    
    const showGallery = generatedImages.length > 0;
    const showEmptyState = !isLoading && !showGallery && !generatedVideoUrl && !generatedPrompts;
    
    const progressPercent = isAutomationRunning
        ? automationProgress.total > 0 ? Math.round((automationProgress.current / automationProgress.total) * 100) : 0
        : imageCount > 0 ? Math.round((generatedImages.length / imageCount) * 100) : 0;

    return (
        <div className="lg:col-span-8 xl:col-span-9 bg-[#1e293b] rounded-xl flex flex-col p-4 sm:p-5 h-[calc(100vh-220px)] min-h-[600px] shadow-2xl shadow-black/30 border border-slate-700/50">
            {isLoading ? (
                <div className="flex-grow flex flex-col items-center justify-center text-center p-4">
                     <div className="relative w-24 h-24">
                        <div className="absolute inset-0 border-4 border-slate-700 rounded-full"></div>
                        <div className="absolute inset-0 border-4 border-orange-500 rounded-full animate-spin border-t-transparent"></div>
                        <div className="w-full h-full flex items-center justify-center text-orange-400 font-bold text-lg">{progressPercent}%</div>
                    </div>
                    <p className="mt-6 text-lg font-semibold text-slate-300">{loadingMessage || 'Đang tạo...'}</p>
                    <p className="text-sm text-slate-400 mt-1">Quá trình này có thể mất vài phút, xin vui lòng chờ.</p>
                </div>
            ) : error ? (
                <ErrorState message={error} onDismiss={() => setError(null)} />
            ) : generatedVideoUrl ? (
                <div className="flex-grow flex items-center justify-center">
                    <video src={generatedVideoUrl} controls autoPlay className="max-w-full max-h-full rounded-lg" />
                </div>
            ) : activeTab === 'prompt' && generatedPrompts ? (
                <PromptDisplay
                    promptsText={generatedPrompts}
                    copyToClipboard={props.copyToClipboard}
                    onGenerate={props.handleGenerateFromArchitecturalPrompt}
                />
            ) : activeTab === 'canva' && sourceImage ? (
                <InteractiveCanvas
                    bgImage={sourceImage}
                    canvaObjects={canvaObjects}
                    canvaObjectTransforms={canvaObjectTransforms}
                    setCanvaObjectTransforms={setCanvaObjectTransforms}
                    selectedCanvaObjectIndex={selectedCanvaObjectIndex}
                    setSelectedCanvaObjectIndex={setSelectedCanvaObjectIndex}
                    isCanvaLayoutLocked={isCanvaLayoutLocked}
                />
            ) : activeTab === 'virtualTour' && sourceImage ? (
                <VirtualTourPanel sourceImage={sourceImage} handleVirtualTourMove={handleVirtualTourMove} />
            ) : showGallery ? (
                 <div className="flex-grow flex flex-col gap-4 overflow-hidden">
                    <div className="flex-grow relative rounded-lg bg-black/30 p-2 h-0 min-h-[400px]">
                         {galleryLayout === 'grid' ? (
                             <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2 h-full overflow-y-auto">
                                 {generatedImages.map((img, index) => (
                                     <div key={index} className="relative group w-full aspect-video cursor-pointer" onClick={() => { setSelectedImage(img); setGalleryLayout('single'); }}>
                                         <img src={img} alt={`Generated ${index + 1}`} className="w-full h-full object-contain" />
                                         <ImageActions imageUrl={img} isGrid={true} {...props} />
                                     </div>
                                 ))}
                             </div>
                         ) : selectedImage ? (
                             <div className="w-full h-full relative flex items-center justify-center">
                                 <img src={selectedImage} alt="Selected" className="max-w-full max-h-full object-contain" />
                                 <div className="absolute top-4 right-4 flex-col gap-3 z-10 hidden lg:flex">
                                     <ImageActions imageUrl={selectedImage} isGrid={false} {...props} />
                                 </div>
                                 <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 bg-slate-800/80 p-2 rounded-xl backdrop-blur-sm">
                                     <button onClick={() => props.handleUpscaleImage(selectedImage, '2K')} className="px-3 py-1.5 text-xs font-semibold bg-slate-700/70 hover:bg-slate-600 rounded-md">UPSCALE 2K</button>
                                     <button onClick={() => props.handleUpscaleImage(selectedImage, '4K')} className="px-3 py-1.5 text-xs font-semibold bg-slate-700/70 hover:bg-slate-600 rounded-md">UPSCALE 4K</button>
                                     <button onClick={() => props.handleUpscaleImage(selectedImage, '8K')} className="px-3 py-1.5 text-xs font-semibold bg-slate-700/70 hover:bg-slate-600 rounded-md">UPSCALE 8K</button>
                                 </div>
                             </div>
                         ) : null}
                         {isSelectingArea && sourceImage && <AreaSelector ref={props.areaSelectorRef} sourceImage={sourceImage} onAreaSelected={onAreaSelected} />}
                         {isEditingMask && sourceImage && (editTool === 'lasso' ? <ImageEditor ref={props.lassoEditorRef} sourceImage={sourceImage} onMaskReady={setMaskImage} strokeWidth={brushSize} /> : <BrushEditor ref={props.brushEditorRef} sourceImage={sourceImage} onMaskReady={setMaskImage} brushSize={brushSize} />)}
                    </div>
                    <div className="flex-shrink-0">
                        <div className="flex justify-between items-center mb-2 px-1">
                            <h3 className="text-base font-semibold text-slate-300">Kết Quả Render</h3>
                            <div className="flex items-center gap-1 bg-slate-900/70 p-1 rounded-md">
                                <button onClick={() => setGalleryLayout('single')} className={`px-3 py-1 text-xs font-semibold rounded ${galleryLayout === 'single' ? 'bg-orange-600 text-white' : 'hover:bg-slate-700'}`}>Focus</button>
                                <button onClick={() => setGalleryLayout('grid')} className={`px-3 py-1 text-xs font-semibold rounded ${galleryLayout === 'grid' ? 'bg-orange-600 text-white' : 'hover:bg-slate-700'}`}>Grid</button>
                            </div>
                        </div>
                        <div className="grid grid-cols-4 md:grid-cols-8 gap-2">
                            {generatedImages.map((img, index) => (
                                <div key={index} className={`relative rounded-md cursor-pointer aspect-square ${selectedImage === img && galleryLayout === 'single' ? 'ring-2 ring-orange-500' : 'hover:ring-2 hover:ring-slate-500'}`} onClick={() => { setSelectedImage(img); setGalleryLayout('single'); }}>
                                    <img src={img} alt={`Thumbnail ${index + 1}`} className="w-full h-full object-cover rounded-md" />
                                </div>
                            ))}
                        </div>
                    </div>
                 </div>
            ) : showEmptyState ? (
                <div className="flex-grow flex flex-col items-center justify-center text-center p-4">
                     <Icon name="camera" className="w-16 h-16 mb-4 text-slate-600" />
                     <h3 className="text-xl font-semibold text-slate-400">Chưa có kết quả</h3>
                     <p className="mt-2 text-sm text-slate-500 max-w-sm">
                         {activeTab === 'prompt' ? "Tải ảnh lên và nhấn 'Tạo Promt' để AI phân tích và đưa ra các gợi ý góc chụp." : "Sau khi tạo, kết quả của bạn sẽ được hiển thị tại đây."}
                     </p>
                </div>
            ) : null}
        </div>
    );
};
