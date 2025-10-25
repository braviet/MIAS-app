import React, { useState, useCallback, useRef, useEffect } from 'react';
import type { SourceImage, HistoryItem, ActiveTab, AspectRatio, EditSubMode, ObjectTransform } from './types';
import { generateImages, editImage, generateVideo, mergeImages, generatePromptFromImage, placeAndRenderFurniture, generateArchitecturalPrompts, upscaleImage, generateVirtualTourFrame, generateClayRender, generateHandDrawnSketch } from './services/geminiService';
import { sourceImageToDataUrl, copyToClipboard, dataUrlToSourceImage, parseApiError } from './utils';
import { useHistory } from './hooks/useHistory';

import { WelcomeScreen } from './components/WelcomeScreen';
import { Header } from './components/Header';
import { TopNavBar } from './components/TopNavBar';
import { ControlPanel } from './components/ControlPanel';
import { GalleryPanel } from './components/GalleryPanel';
import { HistoryPanel } from './components/HistoryPanel';
import { FullscreenViewer } from './components/FullscreenViewer';
import { Icon } from './components/icons';

const DAILY_FREE_GENERATIONS = 50; // Default number of free generations per day

export default function App() {
  const [isAppStarted, setIsAppStarted] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('create');
  const [sourceImage, setSourceImage] = useState<SourceImage | null>(null);
  const [sourceImage2, setSourceImage2] = useState<SourceImage | null>(null);
  const [referenceImage, setReferenceImage] = useState<SourceImage | null>(null);
  const [editReferenceImage, setEditReferenceImage] = useState<SourceImage | null>(null);
  const [maskImage, setMaskImage] = useState<SourceImage | null>(null);
  const [prompt, setPrompt] = useState('Ảnh chụp thực tế ngôi nhà');
  const [imageCount, setImageCount] = useState(4);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('auto');
  const [generatedImages, setGeneratedImages] = useState<string[]>([]);
  const [generatedVideoUrl, setGeneratedVideoUrl] = useState<string | null>(null);
  const [generatedPrompts, setGeneratedPrompts] = useState<string | null>(null);
  const [promptTabSourceImage, setPromptTabSourceImage] = useState<SourceImage | null>(null);
  const [lastUsedPrompt, setLastUsedPrompt] = useState('');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const { history, addHistoryItem, clearHistory, setHistory } = useHistory();
  const [isEditingMask, setIsEditingMask] = useState(false);
  const [isSelectingArea, setIsSelectingArea] = useState(false);
  const [brushSize, setBrushSize] = useState(20);
  const [planTo3dMode, setPlanTo3dMode] = useState<'render' | 'colorize'>('render');
  const [editSubMode, setEditSubMode] = useState<EditSubMode>('inpaint');
  const [editTool, setEditTool] = useState<'lasso' | 'brush'>('brush');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [videoModel, setVideoModel] = useState<'veo-3.1-fast-generate-preview' | 'veo-3.1-generate-preview'>('veo-3.1-fast-generate-preview');
  const [error, setError] = useState<string | null>(null);
  
  const [remainingGenerations, setRemainingGenerations] = useState<number | null>(null);

  const [imageWeight, setImageWeight] = useState<number | 'auto'>(70);
  const [isGeneratingClayRender, setIsGeneratingClayRender] = useState(false);
  const [isGeneratingSketch, setIsGeneratingSketch] = useState(false);

  const [canvaObjects, setCanvaObjects] = useState<SourceImage[]>([]);
  const [canvaObjectTransforms, setCanvaObjectTransforms] = useState<ObjectTransform[]>([]);
  const [selectedCanvaObjectIndex, setSelectedCanvaObjectIndex] = useState<number | null>(null);
  const [isCanvaLayoutLocked, setIsCanvaLayoutLocked] = useState(false);

  const [isApiKeySelected, setIsApiKeySelected] = useState(false);
  const [checkingApiKey, setCheckingApiKey] = useState(true);

  const [galleryLayout, setGalleryLayout] = useState<'single' | 'grid'>('single');
  
  const [isAutomationRunning, setIsAutomationRunning] = useState(false);
  const [automationProgress, setAutomationProgress] = useState({ current: 0, total: 0 });

  const lassoEditorRef = useRef<{ clear: () => void }>(null);
  const brushEditorRef = useRef<{ clear: () => void }>(null);
  const areaSelectorRef = useRef<{ clear: () => void }>(null);
  
  useEffect(() => {
    // Check for API key status on mount, required for Veo model
    const checkApiKey = async () => {
        if (typeof (window as any).aistudio?.hasSelectedApiKey === 'function') {
            const hasKey = await (window as any).aistudio.hasSelectedApiKey();
            setIsApiKeySelected(hasKey);
        }
        setCheckingApiKey(false);
    };
    checkApiKey();

    const today = new Date().toISOString().split('T')[0];
    try {
        const storedUsage = localStorage.getItem('mias-usage');
        if (storedUsage) {
            const { count, lastReset } = JSON.parse(storedUsage);
            if (lastReset === today) {
                setRemainingGenerations(count);
            } else {
                localStorage.setItem('mias-usage', JSON.stringify({ count: DAILY_FREE_GENERATIONS, lastReset: today }));
                setRemainingGenerations(DAILY_FREE_GENERATIONS);
            }
        } else {
            localStorage.setItem('mias-usage', JSON.stringify({ count: DAILY_FREE_GENERATIONS, lastReset: today }));
            setRemainingGenerations(DAILY_FREE_GENERATIONS);
        }
    } catch (e) {
        console.error("Failed to read/write usage stats", e);
        setRemainingGenerations(DAILY_FREE_GENERATIONS); // Fallback
    }
  }, []);

  const consumeGenerations = useCallback((amount: number) => {
    setRemainingGenerations(prev => {
        if (prev === null) return null;
        const newCount = Math.max(0, prev - amount);
        try {
            const today = new Date().toISOString().split('T')[0];
            localStorage.setItem('mias-usage', JSON.stringify({ count: newCount, lastReset: today }));
        } catch (e) {
            console.error("Failed to update usage stats", e);
        }
        return newCount;
    });
  }, []);

  const resetGenerationsDueToLimit = useCallback(() => {
     setRemainingGenerations(0);
     try {
        const today = new Date().toISOString().split('T')[0];
        localStorage.setItem('mias-usage', JSON.stringify({ count: 0, lastReset: today }));
    } catch (e) {
        console.error("Failed to reset usage stats", e);
    }
  }, []);

  useEffect(() => {
    if (generatedImages.length > 0 && !selectedImage) {
      setSelectedImage(generatedImages[0]);
    }
  }, [generatedImages, selectedImage]);
  
  useEffect(() => {
      if (activeTab !== 'edit' || !sourceImage) setIsEditingMask(false);
      if (activeTab !== 'cameraAngle' || !sourceImage) setIsSelectingArea(false);
  }, [activeTab, sourceImage]);

  useEffect(() => {
    if (activeTab === 'edit' && sourceImage && editTool === 'lasso') {
      setIsEditingMask(true);
    } else {
      setIsEditingMask(false);
    }
  }, [activeTab, sourceImage, editTool]);

  const handleDeleteSelectedCanvaObject = useCallback((indexToDelete?: number) => {
    const targetIndex = typeof indexToDelete === 'number' ? indexToDelete : selectedCanvaObjectIndex;

    if (targetIndex === null || targetIndex < 0) return;
    
    setCanvaObjects(prev => prev.filter((_, i) => i !== targetIndex));
    setCanvaObjectTransforms(prev => prev.filter((_, i) => i !== targetIndex));
    
    // Adjust selected index if it's affected by deletion
    setSelectedCanvaObjectIndex(prevSelected => {
        if (prevSelected === null) return null;
        if (prevSelected === targetIndex) return null; // Deleted the selected one
        if (prevSelected > targetIndex) return prevSelected - 1; // Item before it was deleted
        return prevSelected; // Unaffected
    });
  }, [selectedCanvaObjectIndex]);
  
  const handleBringToFront = useCallback((index: number) => {
      if (index < 0) return;

      setCanvaObjects(prev => {
          if (index >= prev.length - 1) return prev;
          const newArr = [...prev];
          const [item] = newArr.splice(index, 1);
          newArr.push(item);
          return newArr;
      });

      setCanvaObjectTransforms(prev => {
          if (index >= prev.length - 1) return prev;
          const newArr = [...prev];
          const [item] = newArr.splice(index, 1);
          newArr.push(item);
          return newArr;
      });
      
      setSelectedCanvaObjectIndex(canvaObjects.length - 1);
  }, [canvaObjects.length]);

  const handleSendToBack = useCallback((index: number) => {
      if (index < 0) return;
      
      setCanvaObjects(prev => {
          if (index <= 0) return prev;
          const newArr = [...prev];
          const [item] = newArr.splice(index, 1);
          newArr.unshift(item);
          return newArr;
      });

      setCanvaObjectTransforms(prev => {
          if (index <= 0) return prev;
          const newArr = [...prev];
          const [item] = newArr.splice(index, 1);
          newArr.unshift(item);
          return newArr;
      });
      
      setSelectedCanvaObjectIndex(0);
  }, []);


  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
        // Only trigger if an object is selected in the canva tab and the key is Backspace
        if (activeTab === 'canva' && selectedCanvaObjectIndex !== null && event.key === 'Backspace') {
            event.preventDefault(); // Prevent browser from navigating back
            handleDeleteSelectedCanvaObject();
        }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
        window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeTab, selectedCanvaObjectIndex, handleDeleteSelectedCanvaObject]);


  const handleSourceImageUpload = (image: SourceImage) => {
    // If in canva tab, a new background means we should clear old decor and any previous results.
    if (activeTab === 'canva') {
        setCanvaObjects([]);
        setCanvaObjectTransforms([]);
        setSelectedCanvaObjectIndex(null);
        setGeneratedImages([]); // Clear results to show the interactive canvas
        setSelectedImage(null);
    }

    setSourceImage(image);
    if (activeTab === 'prompt') {
      setPromptTabSourceImage(image);
      setGeneratedPrompts(null);
    }
    
    setSourceImage2(null);
    setMaskImage(null);
    setEditReferenceImage(null);
    setIsSelectingArea(false);
    lassoEditorRef.current?.clear();
    brushEditorRef.current?.clear();
    areaSelectorRef.current?.clear();

    // When NOT in canva OR prompt, the new source image becomes the only "generated" image to display it.
    if (activeTab !== 'canva' && activeTab !== 'prompt' && activeTab !== 'virtualTour' && activeTab !== 'automation') {
        const dataUrl = sourceImageToDataUrl(image);
        setGeneratedImages([dataUrl]);
        setSelectedImage(dataUrl);
    } else {
        setGeneratedImages([]);
        setSelectedImage(null);
    }

    setGeneratedVideoUrl(null);
    setGalleryLayout('single');

    if (activeTab === 'create') setPrompt('Ảnh chụp thực tế ngôi nhà');
    else if (activeTab === 'cameraAngle' || activeTab === 'edit' || activeTab === 'video' || activeTab === 'canva' || activeTab === 'prompt' || activeTab === 'virtualTour' || activeTab === 'automation') setPrompt('');
    else if (activeTab === 'planTo3d') setPrompt('Tạo ảnh render 3D nội thất từ bản vẽ 2D này, góc nhìn eye-level, chân thực');
  };
  
  const handleTabChange = (tab: ActiveTab) => {
      setActiveTab(tab);

      if (tab === 'prompt') {
          setSourceImage(promptTabSourceImage);
          // Always clear the gallery panel for the prompt tab on switch.
          // It will either show prompts if they exist, or the empty state.
          setGeneratedImages([]);
          setSelectedImage(null);
      } else {
        setGeneratedImages([]);
        setSelectedImage(null);
      }
      
      setGeneratedVideoUrl(null);
      setReferenceImage(null);
      setEditReferenceImage(null);
      setMaskImage(null);
      setSourceImage2(null);
      setIsSelectingArea(false);
      setEditTool('brush');
      setEditSubMode('inpaint');
      setGalleryLayout('single');
      setIsAutomationRunning(false);
      setAutomationProgress({ current: 0, total: 0 });
      
      // Reset canva state
      setCanvaObjects([]);
      setCanvaObjectTransforms([]);
      setSelectedCanvaObjectIndex(null);
      setIsCanvaLayoutLocked(false);
      
      if (tab === 'create') setPrompt('Ảnh chụp thực tế ngôi nhà');
      else if (tab === 'cameraAngle' || tab === 'edit' || tab === 'video' || tab === 'canva' || tab === 'prompt' || activeTab === 'virtualTour') setPrompt('');
      else if (tab === 'automation') setPrompt('một ngôi nhà hiện đại, ánh sáng ban ngày, ảnh thực tế');
      else if (tab === 'planTo3d') {
        setPrompt('Tạo ảnh render 3D nội thất từ bản vẽ 2D này, góc nhìn eye-level, chân thực');
        setPlanTo3dMode('render');
      }
  };

  const handleAreaSelectedAndGenerate = useCallback(async (areaImage: SourceImage | null) => {
    if (!sourceImage || !areaImage) return;

    setIsSelectingArea(false);
    setIsLoading(true);
    setGeneratedImages([]);
    setSelectedImage(null);
    setGeneratedVideoUrl(null);
    setLoadingMessage("Bắt đầu quá trình tạo...");
    setLastUsedPrompt("Chụp cận cảnh theo vùng đã chọn.");
    setError(null);

    try {
        const finalPrompt = `The user has provided an image with an orange rectangle drawn on it. This rectangle is a visual instruction identifying a region of interest. **The rectangle itself MUST NOT appear in your final generated images.** Your task is to act as a professional architectural photographer. Generate ${imageCount} distinct, detailed, close-up photographs of the area inside the rectangle. Each of the images must be from a **DIFFERENT camera angle** (e.g., one straight-on, one from a low angle, one from a 45-degree angle, one detail shot of a specific feature within the area). All generated photographs must be clean, without any annotations, and must perfectly maintain the style, lighting, and materials of the original image, simply from a much closer and varied perspective.`;
        
        const images = await generateImages(areaImage, finalPrompt, imageCount, null);

        if (images.length > 0) {
            setGeneratedImages(images);
            setGalleryLayout(images.length > 1 ? 'grid' : 'single');
            consumeGenerations(imageCount);
            await addHistoryItem({
                tab: activeTab,
                sourceImage,
                sourceImage2: null,
                referenceImage: null,
                prompt: "Chụp cận cảnh theo vùng đã chọn.",
                imageCount,
                generatedImages: images,
                generatedPrompts: null,
            });
        }
    } catch (error) {
        console.error("Generation failed:", error);
        const parsedError = parseApiError(error);
        if (parsedError.status === "RESOURCE_EXHAUSTED") {
            resetGenerationsDueToLimit();
        }
        setError("Đã xảy ra lỗi khi tạo. Vui lòng kiểm tra API key và thử lại.");
    } finally {
        setIsLoading(false);
        setLoadingMessage('');
    }
  }, [sourceImage, imageCount, activeTab, addHistoryItem, consumeGenerations, resetGenerationsDueToLimit]);

  const handleGeneration = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setGeneratedImages([]);
    setSelectedImage(null);
    setGeneratedVideoUrl(null);
    setGeneratedPrompts(null);
    setLastUsedPrompt(prompt);

    try {
        if (activeTab === 'create') {
            setLoadingMessage('Đang tạo ảnh...');
            const images = await generateImages(sourceImage, prompt, imageCount, referenceImage, aspectRatio, imageWeight);
            if (images.length > 0) {
                setGeneratedImages(images);
                setGalleryLayout(images.length > 1 ? 'grid' : 'single');
                consumeGenerations(imageCount);
                await addHistoryItem({ tab: activeTab, sourceImage, sourceImage2: null, referenceImage, prompt, imageCount, generatedImages: images, generatedPrompts: null, imageWeight });
            }
        } else if (activeTab === 'cameraAngle') {
            if (!sourceImage) throw new Error("Source image is required for this tab.");
            setLoadingMessage('Đang tạo ảnh...');
            const images = await generateImages(sourceImage, prompt, imageCount, null);
            if (images.length > 0) {
                setGeneratedImages(images);
                setGalleryLayout(images.length > 1 ? 'grid' : 'single');
                consumeGenerations(imageCount);
                await addHistoryItem({ tab: activeTab, sourceImage, sourceImage2: null, referenceImage: null, prompt, imageCount, generatedImages: images, generatedPrompts: null });
            }
        } else if (activeTab === 'edit') {
            if (!sourceImage) throw new Error("Source image is required for this tab.");
            setLoadingMessage('Đang chỉnh sửa ảnh...');
            let images: string[] = [];
            if (editSubMode === 'inpaint') {
                if (!maskImage) throw new Error("Mask is required for inpainting.");
                images = await editImage(sourceImage, maskImage, prompt, imageCount, editReferenceImage);
            } else {
                if (!sourceImage2) throw new Error("Second source image is required for merging.");
                images = await mergeImages(sourceImage, sourceImage2, prompt, imageCount);
            }
            if (images.length > 0) {
                setGeneratedImages(images);
                setGalleryLayout(images.length > 1 ? 'grid' : 'single');
                consumeGenerations(imageCount);
                await addHistoryItem({ tab: activeTab, sourceImage, sourceImage2, referenceImage: editReferenceImage, prompt, imageCount, generatedImages: images, generatedPrompts: null });
            }
        } else if (activeTab === 'planTo3d') {
            if (!sourceImage) throw new Error("Source image is required for this tab.");
            setLoadingMessage('Đang tạo ảnh 3D...');
            const images = await generateImages(sourceImage, prompt, imageCount, referenceImage);
             if (images.length > 0) {
                setGeneratedImages(images);
                setGalleryLayout(images.length > 1 ? 'grid' : 'single');
                consumeGenerations(imageCount);
                await addHistoryItem({ tab: activeTab, sourceImage, sourceImage2: null, referenceImage, prompt, imageCount, generatedImages: images, generatedPrompts: null });
            }
        } else if (activeTab === 'video') {
            if (!sourceImage) throw new Error("Source image is required for video generation.");
            if (!isApiKeySelected) {
                await (window as any).aistudio.openSelectKey();
                setIsApiKeySelected(true); // Assume success to avoid race condition
            }
            setGalleryLayout('single');
            const videoUrl = await generateVideo(sourceImage, prompt, videoModel, setLoadingMessage);
            setGeneratedVideoUrl(videoUrl);
            consumeGenerations(1);
            await addHistoryItem({ tab: activeTab, sourceImage, sourceImage2: null, referenceImage: null, prompt, imageCount: 1, generatedImages: [], generatedPrompts: null, videoModel });
        } else if (activeTab === 'canva') {
            if (!sourceImage) throw new Error("Background image is required for canva mix.");
            setLoadingMessage('Đang kết hợp ảnh...');
            const placements = canvaObjects.map((obj, i) => ({ image: obj, transform: canvaObjectTransforms[i] }));
            const images = await placeAndRenderFurniture(sourceImage, placements, imageCount);
            if (images.length > 0) {
                setGeneratedImages(images);
                setGalleryLayout(images.length > 1 ? 'grid' : 'single');
                consumeGenerations(imageCount);
                await addHistoryItem({ tab: activeTab, sourceImage, sourceImage2: null, referenceImage: null, prompt: "Canva Mix generation", imageCount, generatedImages: images, generatedPrompts: null });
            }
        } else if (activeTab === 'prompt') {
            if (!sourceImage) throw new Error("Source image is required for prompt generation.");
            setLoadingMessage('Đang tạo promts...');
            setGalleryLayout('single');
            const prompts = await generateArchitecturalPrompts(sourceImage);
            setGeneratedPrompts(prompts);
            consumeGenerations(1);
            await addHistoryItem({ tab: activeTab, sourceImage, sourceImage2: null, referenceImage: null, prompt: 'Generated prompts from image', imageCount: 0, generatedImages: [], generatedPrompts: prompts });
        }
    } catch (error) {
        console.error("Generation failed:", error);
        
        const parsedError = parseApiError(error);
        let userMessage = `Đã xảy ra lỗi khi tạo: ${parsedError.message}`;

        // Specific handling for different error types
        if (activeTab === 'video' && (parsedError.status === "NOT_FOUND" || parsedError.message.includes("Requested entity was not found"))) {
            userMessage = "API key không hợp lệ hoặc không có quyền truy cập. Vui lòng chọn lại API key.";
            setIsApiKeySelected(false);
        } else if (parsedError.status === "RESOURCE_EXHAUSTED") {
            userMessage = "Bạn đã đạt đến giới hạn sử dụng.\n\nBạn đã vượt quá giới hạn lượt tạo ảnh miễn phí trong ngày. Vui lòng thử lại sau hoặc xem xét nâng cấp gói của bạn.\n\nTìm hiểu thêm tại:\nhttps://ai.google.dev/gemini-api/docs/billing";
            resetGenerationsDueToLimit();
        }
        
        setError(userMessage);
    } finally {
        setIsLoading(false);
        setLoadingMessage('');
    }
  }, [
    activeTab, sourceImage, sourceImage2, referenceImage, editReferenceImage, prompt, imageCount, aspectRatio, maskImage, editSubMode,
    addHistoryItem, videoModel, isApiKeySelected, canvaObjects, canvaObjectTransforms, imageWeight, consumeGenerations, resetGenerationsDueToLimit
  ]);

    const handleStartAutomation = useCallback(async () => {
    if (!sourceImage) {
        setError("Vui lòng tải ảnh lên để bắt đầu quy trình.");
        return;
    }

    setIsLoading(true);
    setIsAutomationRunning(true);
    setGeneratedImages([]);
    setSelectedImage(null);
    setError(null);
    setGalleryLayout('grid');

    try {
        setLoadingMessage("Bước 1/2: Đang tạo các góc chụp khả thi...");
        setAutomationProgress({ current: 0, total: 0 });
        const architecturalPromptsText = await generateArchitecturalPrompts(sourceImage);
        consumeGenerations(1);
        const promptLines = architecturalPromptsText.split('\n').filter(line => line.trim() !== '' && !line.includes('(') && !line.includes(')'));

        if (promptLines.length === 0) {
            throw new Error("Không thể tạo được promt góc chụp nào từ ảnh.");
        }

        setAutomationProgress({ current: 0, total: promptLines.length });
        const basePrompt = prompt;
        let allGeneratedImages: string[] = [];

        for (let i = 0; i < promptLines.length; i++) {
            const cameraAnglePrompt = promptLines[i];
            const finalPrompt = `${basePrompt}, ${cameraAnglePrompt}`;
            
            setLoadingMessage(`Bước 2/2: Đang tạo ảnh ${i + 1}/${promptLines.length}...`);
            const images = await generateImages(sourceImage, finalPrompt, 1, null, '16:9');
            
            if (images.length > 0) {
                allGeneratedImages = [...allGeneratedImages, ...images];
                setGeneratedImages(allGeneratedImages);
                consumeGenerations(1);
            }
            setAutomationProgress({ current: i + 1, total: promptLines.length });
        }
        
        await addHistoryItem({
            tab: 'automation',
            sourceImage,
            sourceImage2: null,
            referenceImage: null,
            prompt: `Quy trình tự động: ${basePrompt}`,
            imageCount: allGeneratedImages.length,
            generatedImages: allGeneratedImages,
            generatedPrompts: architecturalPromptsText,
        });

    } catch (error) {
        console.error("Automation failed:", error);
        const parsedError = parseApiError(error);
        if (parsedError.status === "RESOURCE_EXHAUSTED") {
            resetGenerationsDueToLimit();
        }
        setError(parsedError.message);
    } finally {
        setIsLoading(false);
        setIsAutomationRunning(false);
        setLoadingMessage('');
        setAutomationProgress({ current: 0, total: 0 });
    }
  }, [sourceImage, prompt, addHistoryItem, consumeGenerations, resetGenerationsDueToLimit]);

  const handleVirtualTourMove = useCallback(async (direction: 'lên' | 'xuống' | 'trái' | 'phải' | 'zoom in' | 'zoom out') => {
    if (!sourceImage) return;

    setIsLoading(true);
    setLoadingMessage(`Di chuyển camera...`);
    setError(null);

    try {
        const newFrameDataUrl = await generateVirtualTourFrame(sourceImage, direction);
        if (newFrameDataUrl) {
            const newFrameSourceImage = dataUrlToSourceImage(newFrameDataUrl);
            if (newFrameSourceImage) {
                setSourceImage(newFrameSourceImage);
                consumeGenerations(1);
            } else {
                throw new Error("Could not process new image frame from AI.");
            }
        } else {
            throw new Error("AI did not return a new image frame.");
        }
    } catch (error) {
        console.error("Virtual tour frame generation failed:", error);
        const parsedError = parseApiError(error);
        let userMessage = `Lỗi tạo khung hình: ${parsedError.message}`;

        if (parsedError.status === "RESOURCE_EXHAUSTED") {
            userMessage = "Bạn đã đạt đến giới hạn sử dụng.\n\nBạn đã vượt quá giới hạn lượt tạo ảnh miễn phí trong ngày. Vui lòng thử lại sau hoặc xem xét nâng cấp gói của bạn.\n\nTìm hiểu thêm tại:\nhttps://ai.google.dev/gemini-api/docs/billing";
            resetGenerationsDueToLimit();
        }
        setError(userMessage);
    } finally {
        setIsLoading(false);
        setLoadingMessage('');
    }
  }, [sourceImage, consumeGenerations, resetGenerationsDueToLimit]);

  const handleGenerateFromArchitecturalPrompt = useCallback(async (selectedPrompt: string) => {
    if (!sourceImage) {
        setError("Không tìm thấy ảnh gốc để tạo ảnh mới.");
        return;
    }

    setActiveTab('cameraAngle');
    setPrompt(selectedPrompt);
    
    setIsLoading(true);
    setError(null);
    setGeneratedImages([]);
    setSelectedImage(null);
    setGeneratedVideoUrl(null);
    setGeneratedPrompts(null);
    setLastUsedPrompt(selectedPrompt);
    setGalleryLayout('single');

    try {
        setLoadingMessage('Đang tạo ảnh từ prompt...');
        const images = await generateImages(sourceImage, selectedPrompt, imageCount, null);
        if (images.length > 0) {
            setGeneratedImages(images);
            setGalleryLayout(images.length > 1 ? 'grid' : 'single');
            consumeGenerations(imageCount);
            await addHistoryItem({
                tab: 'cameraAngle',
                sourceImage,
                sourceImage2: null,
                referenceImage: null,
                prompt: selectedPrompt,
                imageCount,
                generatedImages: images,
                generatedPrompts: null,
            });
        }
    } catch (error) {
        console.error("Generation from prompt failed:", error);
        const parsedError = parseApiError(error);
        if (parsedError.status === "RESOURCE_EXHAUSTED") {
            resetGenerationsDueToLimit();
        }
        setError(`Đã xảy ra lỗi khi tạo: ${parsedError.message}`);
    } finally {
        setIsLoading(false);
        setLoadingMessage('');
    }
  }, [sourceImage, imageCount, addHistoryItem, consumeGenerations, resetGenerationsDueToLimit]);

  const handleRestoreHistory = useCallback((item: HistoryItem) => {
      setActiveTab(item.tab);
      setSourceImage(item.sourceImage);
      setSourceImage2(item.sourceImage2 || null);
      setReferenceImage(item.tab === 'create' || item.tab === 'planTo3d' || item.tab === 'automation' ? item.referenceImage : null);
      setEditReferenceImage(item.tab === 'edit' ? item.referenceImage : null);
      setPrompt(item.prompt);
      setImageCount(item.imageCount);
      setGeneratedImages(item.generatedImages);
      setGeneratedPrompts(item.generatedPrompts || null);
      setVideoModel(item.videoModel as any || 'veo-3.1-fast-generate-preview');
      setLastUsedPrompt(item.prompt);
      setImageWeight(item.imageWeight || 70);
      
      // Clear states not in history item
      setMaskImage(null);
      setCanvaObjects([]);
      setCanvaObjectTransforms([]);
      setSelectedCanvaObjectIndex(null);
      setIsCanvaLayoutLocked(false);
      setGalleryLayout(item.generatedImages.length > 1 ? 'grid' : 'single');

      if(item.generatedImages.length > 0) {
        setSelectedImage(item.generatedImages[0]);
      } else {
        setSelectedImage(null);
      }
  }, []);

  const handleStartEditing = useCallback((imageUrl: string) => {
    if (!imageUrl) return;
    const newSourceImage = dataUrlToSourceImage(imageUrl);
    if (newSourceImage) {
        handleTabChange('edit'); // Switch to edit tab
        // Use a timeout to ensure state update from handleTabChange completes
        setTimeout(() => {
            handleSourceImageUpload(newSourceImage);
        }, 0);
    }
  }, [handleTabChange, handleSourceImageUpload]);

  const handleSetSourceAndSwitchToCameraAngle = useCallback((imageUrl: string) => {
    if (!imageUrl) return;
    const newSourceImage = dataUrlToSourceImage(imageUrl);
    if (newSourceImage) {
        handleTabChange('cameraAngle');
        // Use a timeout to ensure state update from handleTabChange completes
        setTimeout(() => {
            handleSourceImageUpload(newSourceImage);
        }, 0);
    }
  }, [handleTabChange, handleSourceImageUpload]);
  
  const handleSetSourceAndSwitchToPromptGen = useCallback((imageUrl: string) => {
    if (!imageUrl) return;
    const newSourceImage = dataUrlToSourceImage(imageUrl);
    if (newSourceImage) {
        handleTabChange('prompt');
        setTimeout(() => {
            setSourceImage(newSourceImage);
            setPromptTabSourceImage(newSourceImage);
            setGeneratedPrompts(null); // Clear any old prompts
        }, 0);
    }
  }, [handleTabChange]);

  const handleApiKeySelect = async () => {
    if (typeof (window as any).aistudio?.openSelectKey === 'function') {
        try {
            await (window as any).aistudio.openSelectKey();
            setIsApiKeySelected(true);
        } catch (error) {
            console.error("Failed to open API key selection:", error);
        }
    } else {
        setError("Chức năng chọn API key không khả dụng.");
    }
  };

  const handleUpscaleImage = useCallback(async (imageUrl: string, targetResolution: '2K' | '4K' | '8K') => {
    if (!imageUrl) return;
    
    const originalSourceImage = dataUrlToSourceImage(imageUrl);
    if (!originalSourceImage) {
        setError("Could not process the selected image.");
        return;
    }

    setIsLoading(true);
    setLoadingMessage(`Đang nâng cấp ảnh lên ${targetResolution}, xin đợi...`);
    setGalleryLayout('single'); // Focus on the image being upscaled
    setError(null);

    try {
        const upscaledImageUrl = await upscaleImage(originalSourceImage, targetResolution);

        if (upscaledImageUrl) {
            const originalIndex = generatedImages.findIndex(img => img === imageUrl);
            consumeGenerations(1);
            
            if (originalIndex !== -1) {
                const newGeneratedImages = [...generatedImages];
                newGeneratedImages[originalIndex] = upscaledImageUrl;
                
                setGeneratedImages(newGeneratedImages);
                setSelectedImage(upscaledImageUrl);
                
                // Update history with the new set of images
                await addHistoryItem({
                    tab: activeTab,
                    sourceImage,
                    sourceImage2,
                    referenceImage: activeTab === 'edit' ? editReferenceImage : referenceImage,
                    prompt: lastUsedPrompt, // Use the prompt that generated the original
                    imageCount,
                    generatedImages: newGeneratedImages,
                    generatedPrompts: null,
                });
            } else {
                 // If for some reason it's not in the list, just show the single upscaled image
                setGeneratedImages([upscaledImageUrl]);
                setSelectedImage(upscaledImageUrl);
            }
        } else {
             setError("Không thể nâng cấp ảnh.");
        }
    } catch (error) {
        console.error("Upscale failed:", error);
        
        const parsedError = parseApiError(error);
        let userMessage = `Đã xảy ra lỗi khi nâng cấp ảnh: ${parsedError.message}`;

        if (parsedError.status === "RESOURCE_EXHAUSTED") {
            userMessage = "Bạn đã đạt đến giới hạn sử dụng.\n\nBạn đã vượt quá giới hạn lượt tạo ảnh miễn phí trong ngày. Vui lòng thử lại sau hoặc xem xét nâng cấp gói của bạn.\n\nTìm hiểu thêm tại:\nhttps://ai.google.dev/gemini-api/docs/billing";
            resetGenerationsDueToLimit();
        }
        
        setError(userMessage);
    } finally {
        setIsLoading(false);
        setLoadingMessage('');
    }
}, [generatedImages, addHistoryItem, activeTab, sourceImage, sourceImage2, editReferenceImage, referenceImage, lastUsedPrompt, imageCount, consumeGenerations, resetGenerationsDueToLimit]);


  if (!isAppStarted) {
    return <WelcomeScreen onStart={() => setIsAppStarted(true)} />;
  }

  return (
    <div className="min-h-screen bg-[#0d1117] text-slate-200 p-4 sm:p-6 lg:p-8">
      {checkingApiKey ? (
        <div className="flex h-screen items-center justify-center">
          <Icon name="cpu-chip" className="w-16 h-16 animate-spin text-slate-500" />
        </div>
      ) : activeTab === 'video' && !isApiKeySelected ? (
         <div className="fixed inset-0 bg-black/80 z-50 flex flex-col items-center justify-center text-center p-6">
            <Icon name="video-camera" className="w-16 h-16 mb-4 text-orange-500" />
            <h2 className="text-3xl font-bold mb-3">Yêu cầu API Key</h2>
            <p className="max-w-lg mb-6 text-slate-300">
                Để tạo video với Veo, bạn cần chọn một API key từ Google AI Studio. Việc sử dụng model này có thể phát sinh chi phí.
            </p>
            <p className="max-w-lg mb-8 text-sm text-slate-400">
                Xem chi tiết về giá tại <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noopener noreferrer" className="text-orange-400 underline hover:text-orange-300">trang thanh toán của Google AI</a>.
            </p>
            <button
                onClick={handleApiKeySelect}
                className="bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 px-8 rounded-lg text-lg transition-transform transform hover:scale-105"
            >
                Chọn API Key
            </button>
         </div>
      ) : null}

      <main className="max-w-[1800px] mx-auto">
        <Header />
        <TopNavBar activeTab={activeTab} onTabChange={handleTabChange} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 mt-8">
            <ControlPanel
                activeTab={activeTab}
                sourceImage={sourceImage}
                setSourceImage={setSourceImage}
                sourceImage2={sourceImage2}
                setSourceImage2={setSourceImage2}
                referenceImage={referenceImage}
                setReferenceImage={setReferenceImage}
                editReferenceImage={editReferenceImage}
                setEditReferenceImage={setEditReferenceImage}
                prompt={prompt}
                setPrompt={setPrompt}
                imageCount={imageCount}
                setImageCount={setImageCount}
                aspectRatio={aspectRatio}
                setAspectRatio={setAspectRatio}
                isLoading={isLoading}
                handleGeneration={handleGeneration}
                handleStartAutomation={handleStartAutomation}
                handleSourceImageUpload={handleSourceImageUpload}
                isSelectingArea={isSelectingArea}
                setIsSelectingArea={setIsSelectingArea}
                areaSelectorRef={areaSelectorRef}
                editTool={editTool}
                setEditTool={setEditTool}
                brushSize={brushSize}
                setBrushSize={setBrushSize}
                lassoEditorRef={lassoEditorRef}
                brushEditorRef={brushEditorRef}
                setMaskImage={setMaskImage}
                planTo3dMode={planTo3dMode}
                setPlanTo3dMode={setPlanTo3dMode}
                editSubMode={editSubMode}
                setEditSubMode={setEditSubMode}
                videoModel={videoModel}
                setVideoModel={setVideoModel}
                canvaObjects={canvaObjects}
                setCanvaObjects={setCanvaObjects}
                canvaObjectTransforms={canvaObjectTransforms}
                setCanvaObjectTransforms={setCanvaObjectTransforms}
                selectedCanvaObjectIndex={selectedCanvaObjectIndex}
                setSelectedCanvaObjectIndex={setSelectedCanvaObjectIndex}
                isCanvaLayoutLocked={isCanvaLayoutLocked}
                setIsCanvaLayoutLocked={setIsCanvaLayoutLocked}
                handleDeleteSelectedCanvaObject={handleDeleteSelectedCanvaObject}
                handleBringToFront={handleBringToFront}
                handleSendToBack={handleSendToBack}
                imageWeight={imageWeight}
                setImageWeight={setImageWeight}
                isGeneratingClayRender={isGeneratingClayRender}
                setIsGeneratingClayRender={setIsGeneratingClayRender}
                isGeneratingSketch={isGeneratingSketch}
                setIsGeneratingSketch={setIsGeneratingSketch}
                remainingGenerations={remainingGenerations}
                consumeGenerations={consumeGenerations}
            />
            <GalleryPanel
                isLoading={isLoading || isGeneratingClayRender || isGeneratingSketch}
                loadingMessage={isGeneratingClayRender ? 'Đang tạo Clay Render...' : isGeneratingSketch ? 'Đang tạo ảnh nét vẽ tay...' : loadingMessage}
                imageCount={imageCount}
                activeTab={activeTab}
                generatedVideoUrl={generatedVideoUrl}
                generatedImages={generatedImages}
                generatedPrompts={generatedPrompts}
                selectedImage={selectedImage}
                setSelectedImage={setSelectedImage}
                lastUsedPrompt={lastUsedPrompt}
                sourceImage={sourceImage}
                sourceImage2={sourceImage2}
                setIsFullscreen={setIsFullscreen}
                handleStartEditing={handleStartEditing}
                handleSetSourceAndSwitchToCameraAngle={handleSetSourceAndSwitchToCameraAngle}
                handleSetSourceAndSwitchToPromptGen={handleSetSourceAndSwitchToPromptGen}
                handleUpscaleImage={handleUpscaleImage}
                copyToClipboard={copyToClipboard}
                isSelectingArea={isSelectingArea}
                onAreaSelected={handleAreaSelectedAndGenerate}
                areaSelectorRef={areaSelectorRef}
                isEditingMask={isEditingMask}
                editTool={editTool}
                brushSize={brushSize}
                lassoEditorRef={lassoEditorRef}
                brushEditorRef={brushEditorRef}
                setMaskImage={setMaskImage}
                canvaObjects={canvaObjects}
                canvaObjectTransforms={canvaObjectTransforms}
                setCanvaObjectTransforms={setCanvaObjectTransforms}
                selectedCanvaObjectIndex={selectedCanvaObjectIndex}
                setSelectedCanvaObjectIndex={setSelectedCanvaObjectIndex}
                isCanvaLayoutLocked={isCanvaLayoutLocked}
                galleryLayout={galleryLayout}
                setGalleryLayout={setGalleryLayout}
                error={error}
                setError={setError}
                handleVirtualTourMove={handleVirtualTourMove}
                handleGenerateFromArchitecturalPrompt={handleGenerateFromArchitecturalPrompt}
                isAutomationRunning={isAutomationRunning}
                automationProgress={automationProgress}
            />
            <HistoryPanel history={history} onRestore={handleRestoreHistory} onClear={clearHistory} />
        </div>

        {isFullscreen && selectedImage && (
            <FullscreenViewer imageUrl={selectedImage} onClose={() => setIsFullscreen(false)} />
        )}
      </main>
    </div>
  );
}