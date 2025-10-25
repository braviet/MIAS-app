import React, { useState, useEffect } from 'react';
import type { ActiveTab, AspectRatio, SourceImage, EditSubMode, ObjectTransform } from '../types';
import { Icon } from './icons';
import { ImageDropzone } from './ImageDropzone';
import { SocialLinks } from './SocialLinks';
import { generatePromptFromImage, generatePromptFromKeywords, generateClayRender, generateHandDrawnSketch } from '../services/geminiService';
import { sourceImageToDataUrl, copyToClipboard, cropImageToAspectRatio, padImageToAspectRatio, dataUrlToSourceImage } from '../utils';
import {
    predefinedReferenceImages, stylePrompts, contextPrompts, lightingPrompts, cameraAnglePrompts,
    planStylePrompts, planRoomTypePrompts, planColorizePrompts, videoPrompts, ASPECT_RATIO_OPTIONS, ASPECT_RATIO_LABELS
} from '../constants';
import { ImageEditor } from './ImageEditor';
import { BrushEditor } from './BrushEditor';

const PromptInput: React.FC<{ prompt: string, setPrompt: React.Dispatch<React.SetStateAction<string>>, placeholder: string }> = ({ prompt, setPrompt, placeholder }) => {
    const handlePaste = async () => {
        try {
            const text = await navigator.clipboard.readText();
            setPrompt(p => p ? `${p} ${text}` : text);
        } catch (err) {
            console.error('Failed to read clipboard contents: ', err);
        }
    };
    return (
        <>
            <div className="flex justify-between items-center mb-2">
                <h3 className="font-semibold text-slate-300">Promt</h3>
                <button onClick={handlePaste} title="Dán" className="text-slate-400 hover:text-orange-400"><Icon name="clipboard" className="w-5 h-5"/></button>
            </div>
            <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={placeholder}
                className="w-full bg-slate-900/70 p-3 rounded-md h-28 resize-none text-sm focus:ring-2 focus:ring-orange-500 focus:outline-none border border-slate-700"
            />
        </>
    );
};

const CreatePanel: React.FC<any> = ({
    sourceImage, setSourceImage, referenceImage, setReferenceImage, prompt, setPrompt,
    imageCount, setImageCount, aspectRatio, setAspectRatio, handleSourceImageUpload,
    imageWeight, setImageWeight, isGeneratingClayRender, setIsGeneratingClayRender,
    isGeneratingSketch, setIsGeneratingSketch, consumeGenerations
}) => {
    const [showReferenceGallery, setShowReferenceGallery] = useState(false);
    const [selectedReferenceCategory, setSelectedReferenceCategory] = useState<keyof typeof predefinedReferenceImages>('building');
    const [isGeneratingPrompt, setIsGeneratingPrompt] = useState(false);
    const [isGeneratingPromptFromText, setIsGeneratingPromptFromText] = useState(false);
    const [isProcessingReference, setIsProcessingReference] = useState(false);
    const [lastManualWeight, setLastManualWeight] = useState(70);

    useEffect(() => {
        if (typeof imageWeight === 'number') {
            setLastManualWeight(imageWeight);
        }
    }, [imageWeight]);

    const handleWeightChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = Number(e.target.value);
        setLastManualWeight(value);
        setImageWeight(value);
    };

    const isAutoMode = imageWeight === 'auto';

    const handleConvertToClayRender = async () => {
        if (!sourceImage) return;
        setIsGeneratingClayRender(true);
        try {
            const clayRenderDataUrl = await generateClayRender(sourceImage);
            if (clayRenderDataUrl) {
                const newSource = dataUrlToSourceImage(clayRenderDataUrl);
                if (newSource) {
                    setSourceImage(newSource);
                    consumeGenerations(1);
                } else {
                    throw new Error("Could not process clay render image.");
                }
            } else {
                throw new Error("Clay render generation returned no image.");
            }
        } catch (err) {
            console.error("Clay render failed:", err);
            alert("Không thể tạo ảnh clay render.");
        } finally {
            setIsGeneratingClayRender(false);
        }
    };

    const handleConvertToSketch = async () => {
        if (!sourceImage) return;
        setIsGeneratingSketch(true);
        try {
            const sketchDataUrl = await generateHandDrawnSketch(sourceImage);
            if (sketchDataUrl) {
                const newSource = dataUrlToSourceImage(sketchDataUrl);
                if (newSource) {
                    setSourceImage(newSource);
                    consumeGenerations(1);
                } else {
                    throw new Error("Could not process sketch image.");
                }
            } else {
                throw new Error("Sketch generation returned no image.");
            }
        } catch (err) {
            console.error("Sketch generation failed:", err);
            alert("Không thể tạo ảnh nét vẽ tay.");
        } finally {
            setIsGeneratingSketch(false);
        }
    };

    const handleGeneratePrompt = async () => {
        if (!sourceImage) {
            alert("Vui lòng tải ảnh lên để tạo promt.");
            return;
        }
        setIsGeneratingPrompt(true);
        try {
            const newPrompt = await generatePromptFromImage(sourceImage);
            setPrompt(newPrompt);
        } catch (error) {
            alert("Không thể tạo promt từ ảnh.");
        } finally {
            setIsGeneratingPrompt(false);
        }
    };

    const handleGeneratePromptFromKeywords = async () => {
        if (!prompt) {
            alert("Vui lòng nhập từ khóa để tạo promt.");
            return;
        }
        setIsGeneratingPromptFromText(true);
        try {
            const newPrompt = await generatePromptFromKeywords(prompt);
            setPrompt(newPrompt);
        } catch (error) {
            alert("Không thể tạo promt từ từ khóa.");
        } finally {
            setIsGeneratingPromptFromText(false);
        }
    };

    const handleReferenceImageUpload = async (newReferenceImage: SourceImage) => {
        if (!sourceImage) {
            setReferenceImage(newReferenceImage);
            return;
        }

        setIsProcessingReference(true);
        try {
            const sourceImg = new Image();
            sourceImg.src = sourceImageToDataUrl(sourceImage);
            await new Promise<void>((resolve, reject) => {
                sourceImg.onload = () => resolve();
                sourceImg.onerror = reject;
            });
            const targetAspectRatio = sourceImg.naturalWidth / sourceImg.naturalHeight;

            const paddedImage = await padImageToAspectRatio(newReferenceImage, targetAspectRatio);
            setReferenceImage(paddedImage);

        } catch (error) {
            console.error("Failed to pad reference image:", error);
            alert("Không thể xử lý ảnh tham chiếu. Sử dụng ảnh gốc.");
            setReferenceImage(newReferenceImage);
        } finally {
            setIsProcessingReference(false);
        }
    };

    const handleSetReferenceFromUrl = async (url: string) => {
        setIsProcessingReference(true);
        try {
            const response = await fetch(url);
            const blob = await response.blob();
            const newReferenceImage = await new Promise<SourceImage>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => {
                    const dataUrl = reader.result as string;
                    const [, base64] = dataUrl.split(',');
                    if (base64) {
                        resolve({ base64, mimeType: blob.type });
                    } else {
                        reject(new Error("Could not read base64 from data URL."));
                    }
                };
                reader.onerror = reject;
                reader.readAsDataURL(blob);
            });
            
            await handleReferenceImageUpload(newReferenceImage);
            setShowReferenceGallery(false);

        } catch (error) {
            alert("Không thể tải ảnh tham chiếu.");
            setIsProcessingReference(false);
        }
    };

    const handlePromptSelect = (selectedPrompt: string, categoryPrompts: string[]) => {
        if (!selectedPrompt) return;
        setPrompt((currentPrompt: string) => {
            let existingPrompt = categoryPrompts.find(p => currentPrompt.includes(p));
            let newPrompt = currentPrompt;
            if (existingPrompt) newPrompt = newPrompt.replace(existingPrompt, selectedPrompt);
            else newPrompt = newPrompt.trim() === '' ? selectedPrompt : `${newPrompt}, ${selectedPrompt}`;
            return newPrompt;
        });
    };
    
    return (
        <div className="space-y-6">
            <section>
                <h3 className="font-semibold text-slate-300 mb-3">1. Tải ảnh lên (Tùy chọn)</h3>
                {sourceImage ? (
                  <div className='space-y-3'>
                      <ImageDropzone onImageUpload={handleSourceImageUpload} className="cursor-pointer rounded-lg"><div className='bg-black/30 rounded-lg p-2'><img src={sourceImageToDataUrl(sourceImage)} alt="Source" className="w-full h-auto object-contain rounded" /></div></ImageDropzone>
                      <button onClick={() => setSourceImage(null)} className='text-red-400 hover:text-red-500 text-sm px-3 py-1.5 rounded-md hover:bg-red-500/10'>Xóa</button>
                  </div>
                ) : (
                  <ImageDropzone onImageUpload={handleSourceImageUpload} className='w-full h-40 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center text-center text-slate-400 text-sm cursor-pointer'>
                      <div><p>Kéo thả, dán, hoặc click</p><p className="text-xs mt-1 text-slate-500">PNG, JPG, WEBP</p></div>
                  </ImageDropzone>
                )}
            </section>

            {sourceImage && (
                <section className="p-4 bg-slate-900/50 rounded-lg border border-slate-700/50 space-y-4">
                    <div>
                        <h3 className="font-semibold text-slate-300 mb-2">Bước trung gian: Tối ưu hoá ảnh gốc</h3>
                        <p className="text-xs text-slate-400 mb-3">Chuyển ảnh thành "Clay Render" hoặc "Nét vẽ tay" giúp AI tập trung vào hình khối, loại bỏ chi tiết nhiễu.</p>
                        <div className="grid grid-cols-2 gap-2">
                             <button 
                                onClick={handleConvertToClayRender} 
                                disabled={isGeneratingClayRender || isGeneratingSketch}
                                className="w-full flex items-center justify-center gap-2 font-semibold py-2.5 px-4 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Icon name={isGeneratingClayRender ? 'cpu-chip' : 'sparkles'} className={`w-5 h-5 ${isGeneratingClayRender ? 'animate-spin' : ''}`} />
                                {isGeneratingClayRender ? 'Đang xử lý...' : 'Clay Render'}
                            </button>
                            <button 
                                onClick={handleConvertToSketch} 
                                disabled={isGeneratingClayRender || isGeneratingSketch}
                                className="w-full flex items-center justify-center gap-2 font-semibold py-2.5 px-4 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Icon name={isGeneratingSketch ? 'cpu-chip' : 'pencil-swoosh'} className={`w-5 h-5 ${isGeneratingSketch ? 'animate-spin' : ''}`} />
                                {isGeneratingSketch ? 'Đang xử lý...' : 'Nét vẽ tay'}
                            </button>
                        </div>
                    </div>
                    <div>
                        <div className="flex justify-between items-center mb-2">
                             <h3 className="font-semibold text-slate-300">Image Weight</h3>
                             <div className="flex items-center gap-1 bg-slate-900/70 p-1 rounded-md">
                                <button onClick={() => setImageWeight('auto')} className={`px-3 py-1 text-xs font-semibold rounded ${isAutoMode ? 'bg-orange-600 text-white' : 'hover:bg-slate-700'}`}>Auto</button>
                                <button onClick={() => setImageWeight(lastManualWeight)} className={`px-3 py-1 text-xs font-semibold rounded ${!isAutoMode ? 'bg-orange-600 text-white' : 'hover:bg-slate-700'}`}>Manual</button>
                             </div>
                        </div>
                        <p className="text-xs text-slate-400 mb-3">Mức độ AI bám sát bố cục ảnh gốc. Auto để AI tự quyết.</p>
                        <div className={`flex items-center gap-4 ${isAutoMode ? 'opacity-50' : ''}`}>
                            <input
                                type="range"
                                min="10"
                                max="95"
                                value={isAutoMode ? lastManualWeight : imageWeight}
                                onChange={handleWeightChange}
                                disabled={isAutoMode}
                                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-orange-500 disabled:cursor-not-allowed"
                            />
                            <span className="font-semibold text-orange-400 w-10 text-center">
                                {isAutoMode ? 'Auto' : imageWeight}
                            </span>
                        </div>
                    </div>
                </section>
            )}

            <section>
                <div className="flex justify-between items-center mb-2">
                  <h3 className="font-semibold text-slate-300">2. Ảnh tham chiếu (Style)</h3>
                  <button onClick={() => setShowReferenceGallery(!showReferenceGallery)} className="text-sm text-orange-400 hover:text-orange-300 px-2 py-1">{showReferenceGallery ? 'Đóng' : 'Chọn ảnh có sẵn'}</button>
                </div>
                {showReferenceGallery && (
                  <div className="bg-slate-900/70 p-3 rounded-md mb-3 border border-slate-700">
                    <div className="flex space-x-1 mb-3 border-b border-slate-700">
                      {(Object.keys(predefinedReferenceImages) as Array<keyof typeof predefinedReferenceImages>).map(cat => (
                        <button key={cat} onClick={() => setSelectedReferenceCategory(cat)} className={`px-3 py-1.5 text-xs font-semibold capitalize rounded-t-md ${selectedReferenceCategory === cat ? 'bg-slate-700 text-white' : 'text-slate-400 hover:bg-slate-800'}`}>{cat}</button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                      {predefinedReferenceImages[selectedReferenceCategory].length > 0 ? (
                        predefinedReferenceImages[selectedReferenceCategory].map(img => <img key={img.url} src={img.url} alt={img.name} onClick={() => handleSetReferenceFromUrl(img.url)} className="w-full h-20 object-cover rounded cursor-pointer hover:ring-2 hover:ring-orange-500" />)
                      ) : <p className="col-span-2 text-center text-xs text-slate-500 py-4">Chưa có ảnh trong mục này.</p>}
                    </div>
                  </div>
                )}
                <p className="text-xs text-slate-400 mb-3">AI sẽ lấy cảm hứng về phong cách, ánh sáng, bối cảnh và vật liệu.</p>
                {isProcessingReference ? (
                    <div className='w-full h-32 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center text-center text-slate-400 text-sm'>
                        <p>Đang xử lý ảnh...</p>
                    </div>
                ) : referenceImage ? (
                  <div className="relative group">
                    <ImageDropzone onImageUpload={handleReferenceImageUpload} className="cursor-pointer rounded-lg"><div className='bg-black/30 rounded-lg p-2'><img src={sourceImageToDataUrl(referenceImage)} alt="Reference" className="w-full h-auto object-contain rounded" /></div></ImageDropzone>
                    <button onClick={() => setReferenceImage(null)} className="absolute top-3 right-3 bg-black/60 rounded-full text-white hover:bg-black/80 p-1 opacity-0 group-hover:opacity-100 z-10"><Icon name="x-circle" className="w-5 h-5" /></button>
                  </div>
                ) : <ImageDropzone onImageUpload={handleReferenceImageUpload} className='w-full h-32 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center text-center text-slate-400 text-sm cursor-pointer'><p>Kéo thả, dán, hoặc click</p></ImageDropzone>}
            </section>
            
            <section>
                <div className="flex justify-between items-center mb-2">
                    <h3 className="font-semibold text-slate-300">3. Promt</h3>
                </div>
                <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Ví dụ: một ngôi nhà hiện đại, ánh sáng ban ngày, ảnh thực tế..."
                    className="w-full bg-slate-900/70 p-3 rounded-md h-28 resize-none text-sm focus:ring-2 focus:ring-orange-500 focus:outline-none border border-slate-700"
                />
                <div className="mt-3 space-y-2">
                  <p className="text-xs text-slate-400 mb-1">Hoặc chọn promt có sẵn để thêm vào:</p>
                  <select onChange={(e) => handlePromptSelect(e.target.value, stylePrompts)} value="" className="w-full bg-slate-900/70 p-3 rounded-md text-sm focus:ring-2 focus:ring-orange-500 focus:outline-none appearance-none border border-slate-700" style={{ background: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%2364748b' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e") right 0.5rem center/1.5em 1.5em no-repeat`}}><option value="" disabled>Phong cách</option>{stylePrompts.map(p => <option key={p} value={p}>{p}</option>)}</select>
                  <select onChange={(e) => handlePromptSelect(e.target.value, contextPrompts)} value="" className="w-full bg-slate-900/70 p-3 rounded-md text-sm focus:ring-2 focus:ring-orange-500 focus:outline-none appearance-none border border-slate-700" style={{ background: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%2364748b' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e") right 0.5rem center/1.5em 1.5em no-repeat`}}><option value="" disabled>Bối cảnh</option>{contextPrompts.map(p => <option key={p} value={p}>{p}</option>)}</select>
                  <select onChange={(e) => handlePromptSelect(e.target.value, lightingPrompts)} value="" className="w-full bg-slate-900/70 p-3 rounded-md text-sm focus:ring-2 focus:ring-orange-500 focus:outline-none appearance-none border border-slate-700" style={{ background: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%2364748b' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e") right 0.5rem center/1.5em 1.5em no-repeat`}}><option value="" disabled>Ánh sáng</option>{lightingPrompts.map(p => <option key={p} value={p}>{p}</option>)}</select>
                </div>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button 
                        onClick={handleGeneratePrompt} 
                        disabled={!sourceImage || isGeneratingPrompt || isGeneratingPromptFromText}
                        className="w-full flex items-center justify-center gap-2 font-semibold py-2.5 px-4 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed"
                    >
                        <Icon name="sparkles" className={`w-5 h-5 ${isGeneratingPrompt ? 'animate-spin' : ''}`} />
                        {isGeneratingPrompt ? 'Đang tạo...' : 'Tạo từ ảnh'}
                    </button>
                    <button 
                        onClick={handleGeneratePromptFromKeywords} 
                        disabled={!prompt || isGeneratingPromptFromText || isGeneratingPrompt}
                        className="w-full flex items-center justify-center gap-2 font-semibold py-2.5 px-4 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed"
                    >
                        <Icon name="sparkles" className={`w-5 h-5 ${isGeneratingPromptFromText ? 'animate-spin' : ''}`} />
                        {isGeneratingPromptFromText ? 'Đang tạo...' : 'Tạo từ Promt'}
                    </button>
                </div>
            </section>

             <section>
                <h3 className="font-semibold text-slate-300 mb-2">4. Tỷ lệ khung hình</h3>
                <p className="text-xs text-slate-400 mb-3">Chỉ có hiệu lực khi không tải lên 'Ảnh gốc'.</p>
                <div className="grid grid-cols-3 gap-2 text-sm">
                    {ASPECT_RATIO_OPTIONS.map(ratio => (
                        <button key={ratio} onClick={() => setAspectRatio(ratio)} className={`py-2 px-2 text-center rounded-md border ${aspectRatio === ratio ? 'bg-orange-600 text-white font-semibold border-orange-500' : 'bg-slate-900/70 hover:bg-slate-700 border-slate-700'}`}>{ASPECT_RATIO_LABELS[ratio]}</button>
                    ))}
                </div>
              </section>

              <section>
                  <h3 className="font-semibold text-slate-300 mb-2">5. Số lượng ảnh</h3>
                  <div className="flex items-center justify-between bg-slate-900/70 rounded-md p-2">
                      <button onClick={() => setImageCount((c: number) => Math.max(1, c - 1))} className="px-4 py-2 rounded text-xl font-bold hover:bg-slate-700">-</button>
                      <span className="text-lg font-semibold">{imageCount}</span>
                      <button onClick={() => setImageCount((c: number) => Math.min(10, c + 1))} className="px-4 py-2 rounded text-xl font-bold hover:bg-slate-700">+</button>
                  </div>
              </section>
        </div>
    );
};

const CameraAnglePanel: React.FC<any> = ({ sourceImage, setSourceImage, prompt, setPrompt, imageCount, setImageCount, isSelectingArea, setIsSelectingArea, areaSelectorRef, handleSourceImageUpload }) => {
    const handleToggleSelectingArea = () => {
        if (!isSelectingArea) {
            areaSelectorRef.current?.clear();
        }
        setIsSelectingArea((prev: boolean) => !prev);
    };

    const handleClearSelection = () => {
        areaSelectorRef.current?.clear();
        if (isSelectingArea) setIsSelectingArea(false);
    };

    return (
        <div className="space-y-6">
            <section>
                <h3 className="font-semibold text-slate-300 mb-3">1. Tải ảnh lên</h3>
                {sourceImage ? (
                    <div className='space-y-3'>
                        <ImageDropzone onImageUpload={handleSourceImageUpload} className="cursor-pointer rounded-lg"><div className='bg-black/30 rounded-lg p-2'><img src={sourceImageToDataUrl(sourceImage)} alt="Source" className="w-full h-auto object-contain rounded" /></div></ImageDropzone>
                        <button onClick={() => setSourceImage(null)} className='text-red-400 hover:text-red-500 text-sm px-3 py-1.5 rounded-md hover:bg-red-500/10'>Xóa</button>
                    </div>
                ) : <ImageDropzone onImageUpload={handleSourceImageUpload} className='w-full h-40 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center text-center text-slate-400 text-sm cursor-pointer'><div><p>Kéo thả, dán, hoặc click</p><p className="text-xs mt-1 text-slate-500">PNG, JPG, WEBP</p></div></ImageDropzone>}
            </section>

            {sourceImage && (
                <section>
                    <h3 className="font-semibold text-slate-300 mb-3">2. Chỉ định góc cận cảnh (Tùy chọn)</h3>
                    <p className="text-xs text-slate-400 mb-3">Vẽ một hình chữ nhật trên ảnh để AI tự động render cận cảnh khu vực đó.</p>
                    <div className='flex items-center gap-2'>
                        <button onClick={handleToggleSelectingArea} className={`w-full flex items-center justify-center gap-2 font-semibold py-2.5 px-4 rounded-lg ${isSelectingArea ? 'bg-red-600 hover:bg-red-700 text-white' : 'bg-slate-700 hover:bg-slate-600 text-slate-200'}`}><Icon name="pencil-swoosh" className="w-5 h-5" />{isSelectingArea ? 'Hủy' : 'Chọn vùng'}</button>
                        {(isSelectingArea) && (<button onClick={handleClearSelection} className='flex-shrink-0 flex items-center justify-center gap-2 text-sm text-slate-300 hover:text-slate-100 px-3 py-2.5 rounded-md bg-slate-900/70 hover:bg-slate-700' title="Xóa vùng chọn"><Icon name="trash" className="w-4 h-4" /></button>)}
                    </div>
                </section>
            )}

            <div className={`${isSelectingArea ? 'opacity-50 pointer-events-none' : ''} transition-opacity space-y-6`}>
                <section>
                    <h3 className="font-semibold text-slate-300 mb-3">3. Chọn góc camera</h3>
                    <select disabled={isSelectingArea} value={cameraAnglePrompts.some(p => p.value === prompt) ? prompt : ""} onChange={(e) => setPrompt(e.target.value)} className="w-full bg-slate-900/70 p-3 rounded-md text-sm focus:ring-2 focus:ring-orange-500 focus:outline-none appearance-none border border-slate-700" style={{ background: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%2364748b' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e") right 0.5rem center/1.5em 1.5em no-repeat`}}><option value="" disabled>-- Chọn góc camera --</option>{cameraAnglePrompts.map(p => <option key={p.display} value={p.value}>{p.display}</option>)}</select>
                </section>
                <section>
                    <h3 className="font-semibold text-slate-300 mb-2">5. Mô tả tùy chỉnh</h3>
                    <textarea disabled={isSelectingArea} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Ví dụ: chụp từ góc 3/4 từ dưới lên..." className="w-full bg-slate-900/70 p-3 rounded-md h-24 resize-none text-sm focus:ring-2 focus:ring-orange-500 focus:outline-none border border-slate-700"/>
                </section>
            </div>
            
            <section>
                <h3 className="font-semibold text-slate-300 mb-2">6. Số lượng ảnh</h3>
                <div className="flex items-center justify-between bg-slate-900/70 rounded-md p-2">
                    <button onClick={() => setImageCount((c: number) => Math.max(1, c - 1))} className="px-4 py-2 rounded text-xl font-bold hover:bg-slate-700">-</button>
                    <span className="text-lg font-semibold">{imageCount}</span>
                    <button onClick={() => setImageCount((c: number) => Math.min(10, c + 1))} className="px-4 py-2 rounded text-xl font-bold hover:bg-slate-700">+</button>
                </div>
            </section>
        </div>
    );
};

const EditPanel: React.FC<any> = ({ 
    sourceImage, setSourceImage, prompt, setPrompt, imageCount, setImageCount, 
    editReferenceImage, setEditReferenceImage, editTool, setEditTool, brushSize, setBrushSize, 
    lassoEditorRef, brushEditorRef, handleSourceImageUpload, setMaskImage,
    editSubMode, setEditSubMode, sourceImage2, setSourceImage2 
}) => {
    const [isMobile, setIsMobile] = React.useState(window.innerWidth < 1024);
    
    React.useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 1024);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const handleEditReferenceImageUpload = async (newReferenceImage: SourceImage) => {
        if (!sourceImage) {
            setEditReferenceImage(newReferenceImage);
            return;
        }

        try {
            const sourceImg = new Image();
            sourceImg.src = sourceImageToDataUrl(sourceImage);
            await new Promise<void>((resolve, reject) => {
                sourceImg.onload = () => resolve();
                sourceImg.onerror = reject;
            });
            const targetAspectRatio = sourceImg.naturalWidth / sourceImg.naturalHeight;

            const paddedImage = await padImageToAspectRatio(newReferenceImage, targetAspectRatio);
            setEditReferenceImage(paddedImage);

        } catch (error) {
            console.error("Failed to pad edit reference image:", error);
            alert("Không thể xử lý ảnh tham chiếu. Sử dụng ảnh gốc.");
            setEditReferenceImage(newReferenceImage);
        }
    };

    const handleSourceImage2Upload = async (newImage: SourceImage) => {
        if (sourceImage && editSubMode !== 'inpaint') {
            const loadingPrompt = prompt;
            setPrompt("Đang xử lý và điều chỉnh tỉ lệ ảnh...");
            try {
                const img1 = new Image();
                img1.src = sourceImageToDataUrl(sourceImage);
                await new Promise((resolve, reject) => {
                    img1.onload = resolve;
                    img1.onerror = reject;
                });
                
                const targetAspectRatio = img1.naturalWidth / img1.naturalHeight;
                const paddedImage = await padImageToAspectRatio(newImage, targetAspectRatio);
                setSourceImage2(paddedImage);
            } catch (error) {
                console.error("Failed to pad image:", error);
                alert("Không thể tự động điều chỉnh tỉ lệ ảnh. Sử dụng ảnh gốc.");
                setSourceImage2(newImage);
            } finally {
                setPrompt(loadingPrompt);
            }
        } else {
            setSourceImage2(newImage);
        }
    };

    const materialChangeOptions = [
        { display: "Thay vật liệu sàn", value: "Thay vật liệu sàn ở ảnh 1 bằng vật liệu mới trong ảnh 2, chia thành từng viên gạch theo tỉ lệ 800x800" },
        { display: "Thay vật liệu thảm", value: "Thay vật liệu thảm ở ảnh 1 bằng thảm họa tiết mới trong ảnh 2" },
        { display: "Thay rèm cửa", value: "Thay rèm cửa ở ảnh 1 bằng rèm cửa mới trong ảnh 2" }
    ];

    const furnitureChangeOptions = [
        { display: "Thay sofa", value: "xóa bộ sofa trong ảnh 1, sau khi xóa xong thêm bộ sofa mới trong ảnh 2 vào vị trí đó, giữ đúng chi tiêt bộ sofa ảnh 2 không được thay đổi thêm bớt" },
        { display: "Thay đèn trùm", value: "xóa đèn trùm trong ảnh 1, sau khi xóa xong thêm đèn trùm mới trong ảnh 2 vào vị trí đó, giữ đúng chi tiêt đèn trùm ảnh 2 không được thay đổi thêm bớt" },
        { display: "Thay bàn trà", value: "xóa bàn trà trong ảnh 1, sau khi xóa xong thêm bàn trà mới trong ảnh 2 vào vị trí đó, giữ đúng chi tiêt bàn trà ảnh 2 không được thay đổi thêm bớt" },
        { display: "Thay kệ tivi", value: "xóa kệ tivi trong ảnh 1, sau khi xóa xong thêm kệ tivi mới trong ảnh 2 vào vị trí đó, giữ đúng chi tiêt kệ tivi ảnh 2 không được thay đổi thêm bớt" },
        { display: "Thay bàn ăn", value: "xóa bàn ăn trong ảnh 1, sau khi xóa xong thêm bàn ăn mới trong ảnh 2 vào vị trí đó, giữ đúng chi tiêt bàn ăn ảnh 2 không được thay đổi thêm bớt" },
        { display: "Thay tủ bếp", value: "xóa tủ bếp trong ảnh 1, sau khi xóa xong thêm tủ bếp mới trong ảnh 2 vào vị trí đó, giữ đúng chi tiêt tủ bếp ảnh 2 không được thay đổi thêm bớt" }
    ];

    const handleSubModeChange = (mode: EditSubMode) => {
        setEditSubMode(mode);
        if (mode === 'mergeHouse') setPrompt('Ghép công trình từ ảnh 2 vào bối cảnh của ảnh 1, giữ nguyên ánh sáng và cây cối của ảnh 1.');
        else if (mode === 'mergeMaterial') setPrompt('Sử dụng vật liệu từ ảnh 2 và áp dụng nó lên bề mặt tường của tòa nhà trong ảnh 1. Giữ nguyên hình khối kiến trúc của ảnh 1.');
        else if (mode === 'mergeFurniture') setPrompt('Thay thế đồ nội thất trong ảnh 1 (ví dụ: ghế sofa) bằng đồ vật tương ứng từ ảnh 2. Giữ nguyên bối cảnh, ánh sáng và không gian nội thất của ảnh 1.');
        else if (mode === 'inpaint') setPrompt('');
    };

    const subModeDescriptions: Record<EditSubMode, string> = {
        inpaint: "Xóa hoặc thay thế đối tượng trong ảnh bằng cách vẽ vùng chọn và nhập mô tả.",
        mergeHouse: "Ghép một công trình mới vào bối cảnh có sẵn.",
        mergeMaterial: "Áp dụng vật liệu từ ảnh thứ hai lên đối tượng trong ảnh gốc.",
        mergeFurniture: "Thay thế đồ nội thất trong ảnh gốc bằng đồ từ ảnh thứ hai."
    };

    const subModePlaceholders: Record<EditSubMode, string> = {
        inpaint: "Ví dụ: thêm một cửa sổ kiểu vòm...",
        mergeHouse: "Mô tả cách ghép hai ảnh...",
        mergeMaterial: "Ví dụ: Thay thảm ở ảnh 1 bằng thảm họa tiết trong ảnh 2",
        mergeFurniture: "Mô tả cách ghép hai ảnh..."
    };

    return (
        <div className="space-y-6">
            <section>
                <h3 className="font-semibold text-slate-300 mb-2">1. Chọn chức năng</h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                    <button onClick={() => handleSubModeChange('inpaint')} className={`py-2 px-2 text-center rounded-md border ${editSubMode === 'inpaint' ? 'bg-orange-600 text-white font-semibold border-orange-500' : 'bg-slate-900/70 hover:bg-slate-700 border-slate-700'}`}>Sửa vùng chọn</button>
                    <button onClick={() => handleSubModeChange('mergeHouse')} className={`py-2 px-2 text-center rounded-md border ${editSubMode === 'mergeHouse' ? 'bg-orange-600 text-white font-semibold border-orange-500' : 'bg-slate-900/70 hover:bg-slate-700 border-slate-700'}`}>Ghép nhà</button>
                    <button onClick={() => handleSubModeChange('mergeMaterial')} className={`py-2 px-2 text-center rounded-md border ${editSubMode === 'mergeMaterial' ? 'bg-orange-600 text-white font-semibold border-orange-500' : 'bg-slate-900/70 hover:bg-slate-700 border-slate-700'}`}>Thay vật liệu</button>
                    <button onClick={() => handleSubModeChange('mergeFurniture')} className={`py-2 px-2 text-center rounded-md border ${editSubMode === 'mergeFurniture' ? 'bg-orange-600 text-white font-semibold border-orange-500' : 'bg-slate-900/70 hover:bg-slate-700 border-slate-700'}`}>Thay nội thất</button>
                </div>
                <p className="text-xs text-slate-400 mt-2 text-center">{subModeDescriptions[editSubMode]}</p>
            </section>

            <section>
                <h3 className="font-semibold text-slate-300 mb-3">
                    {editSubMode === 'inpaint' ? '2. Tải ảnh gốc' : 
                     editSubMode === 'mergeHouse' ? '2. Tải ảnh bối cảnh (Ảnh 1)' : '2. Tải ảnh gốc (Ảnh 1)'}
                </h3>
                {editSubMode === 'mergeHouse' && (
                  <p className="text-xs text-slate-400 mb-3">Ảnh bối cảnh đã bôi đỏ phần khu đất cần ghép nhà</p>
                )}
                {sourceImage ? (
                    <div className='space-y-2'>
                        <div className="relative bg-black/30 p-2 rounded-lg">
                            <img src={sourceImageToDataUrl(sourceImage)} alt="Source" className="w-full h-auto object-contain rounded-lg" />
                            {isMobile && editSubMode === 'inpaint' && (editTool === 'lasso' ? <ImageEditor ref={lassoEditorRef} sourceImage={sourceImage} onMaskReady={setMaskImage} strokeWidth={brushSize}/> : <BrushEditor ref={brushEditorRef} sourceImage={sourceImage} onMaskReady={setMaskImage} brushSize={brushSize}/>)}
                        </div>
                        <button onClick={() => setSourceImage(null)} className='text-sm text-red-400 hover:text-red-500 w-full text-left px-3 py-1.5 rounded-md hover:bg-red-500/10'>Xóa Ảnh & Bắt đầu lại</button>
                    </div>
                ) : <ImageDropzone onImageUpload={handleSourceImageUpload} className='w-full h-40 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center text-center text-slate-400 text-sm cursor-pointer'><div><p>Kéo thả, dán, hoặc click</p><p className="text-xs mt-1 text-slate-500">PNG, JPG, WEBP</p></div></ImageDropzone>}
            </section>

            {sourceImage && (
                <>
                    {editSubMode === 'inpaint' ? (
                        <>
                            <section>
                                <h3 className="font-semibold text-slate-300 mb-3">3. Tải ảnh tham chiếu (Tùy chọn)</h3>
                                <p className="text-xs text-slate-400 mb-3">AI sẽ lấy cảm hứng từ ảnh này để thay đổi vùng đã chọn.</p>
                                {editReferenceImage ? (
                                    <div className="relative group">
                                        <ImageDropzone onImageUpload={handleEditReferenceImageUpload} className="cursor-pointer rounded-lg"><div className='bg-black/30 rounded-lg p-2'><img src={sourceImageToDataUrl(editReferenceImage)} alt="Edit Reference" className="w-full h-auto object-contain rounded" /></div></ImageDropzone>
                                        <button onClick={() => setEditReferenceImage(null)} className="absolute top-3 right-3 bg-black/60 rounded-full text-white hover:bg-black/80 p-1 opacity-0 group-hover:opacity-100 z-10"><Icon name="x-circle" className="w-5 h-5" /></button>
                                    </div>
                                ) : <ImageDropzone onImageUpload={handleEditReferenceImageUpload} className='w-full h-32 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center text-center text-slate-400 text-sm cursor-pointer'><p>Kéo thả, dán, hoặc click</p></ImageDropzone>}
                            </section>
                            <section>
                                <h3 className="font-semibold text-slate-300 mb-3">4. Chọn công cụ & Vẽ vùng chọn</h3>
                                 <div className="flex bg-slate-900/70 rounded-md p-1 space-x-1 mb-4">
                                    <button onClick={() => setEditTool('lasso')} className={`w-1/2 py-2 text-sm rounded ${editTool === 'lasso' ? 'bg-orange-600 text-white font-semibold' : 'text-slate-300 hover:bg-slate-700'}`}>Lasso</button>
                                    <button onClick={() => setEditTool('brush')} className={`w-1/2 py-2 text-sm rounded ${editTool === 'brush' ? 'bg-orange-600 text-white font-semibold' : 'text-slate-300 hover:bg-slate-700'}`}>Tô (Brush)</button>
                                </div>
                                <button onClick={() => { if (editTool === 'lasso') lassoEditorRef.current?.clear(); else brushEditorRef.current?.clear(); setMaskImage(null); }} className='w-full flex items-center justify-center gap-2 text-sm text-slate-300 hover:text-slate-100 px-3 py-2 rounded-md bg-slate-900/70 hover:bg-slate-700'><Icon name="arrow-uturn-left" className="w-4 h-4" />Xóa vùng chọn</button>
                                <div className='mt-4 space-y-2'>
                                    <label htmlFor="brushSize" className="text-sm font-medium text-slate-400">{editTool === 'lasso' ? 'Độ dày đường viền' : 'Kích thước cọ'}: {brushSize}px</label>
                                    <input id="brushSize" type="range" min="1" max={editTool === 'lasso' ? 10 : 50} value={brushSize} onChange={(e) => setBrushSize(Number(e.target.value))} className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-orange-500"/>
                                </div>
                            </section>
                            <section>
                               <PromptInput prompt={prompt} setPrompt={setPrompt} placeholder={subModePlaceholders.inpaint} />
                            </section>
                        </>
                    ) : (
                        <>
                           <section>
                                <h3 className="font-semibold text-slate-300 mb-3">{editSubMode === 'mergeHouse' ? '3. Tải ảnh công trình (Ảnh 2)' : '3. Tải ảnh vật liệu/nội thất (Ảnh 2)'}</h3>
                                <p className="text-xs text-slate-400 mb-3">Lưu ý nên tách nền và tỉ lệ ảnh 2 gần bằng tỉ lệ ảnh 1. Ví dụ cùng tỉ lệ 3:4.</p>
                                {sourceImage2 ? (
                                    <div className='space-y-3'>
                                        <ImageDropzone onImageUpload={handleSourceImage2Upload} className="cursor-pointer rounded-lg"><div className='bg-black/30 rounded-lg p-2'><img src={sourceImageToDataUrl(sourceImage2)} alt="Source 2" className="w-full h-auto object-contain rounded" /></div></ImageDropzone>
                                        <button onClick={() => setSourceImage2(null)} className='text-red-400 hover:text-red-500 text-sm px-3 py-1.5 rounded-md hover:bg-red-500/10'>Xóa</button>
                                    </div>
                                ) : <ImageDropzone onImageUpload={handleSourceImage2Upload} className='w-full h-32 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center text-center text-slate-400 text-sm cursor-pointer'><div><p>Kéo thả, dán, hoặc click</p></div></ImageDropzone>}
                            </section>
                            <section>
                                <PromptInput prompt={prompt} setPrompt={setPrompt} placeholder={subModePlaceholders[editSubMode]}/>
                                {editSubMode === 'mergeMaterial' && (
                                    <div className="mt-3">
                                        <p className="text-xs text-slate-400 mb-1">Hoặc chọn promt mẫu:</p>
                                        <select
                                            value={materialChangeOptions.some(opt => opt.value === prompt) ? prompt : ""}
                                            onChange={(e) => setPrompt(e.target.value)}
                                            className="w-full bg-slate-900/70 p-3 rounded-md text-sm focus:ring-2 focus:ring-orange-500 focus:outline-none appearance-none border border-slate-700"
                                            style={{ background: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%2364748b' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e") right 0.5rem center/1.5em 1.5em no-repeat`}}
                                        >
                                            <option value="" disabled>-- Chọn một tùy chọn --</option>
                                            {materialChangeOptions.map(opt => (
                                                <option key={opt.value} value={opt.value}>{opt.display}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                                {editSubMode === 'mergeFurniture' && (
                                    <div className="mt-3">
                                        <p className="text-xs text-slate-400 mb-1">Hoặc chọn promt mẫu:</p>
                                        <select
                                            value={furnitureChangeOptions.some(opt => opt.value === prompt) ? prompt : ""}
                                            onChange={(e) => setPrompt(e.target.value)}
                                            className="w-full bg-slate-900/70 p-3 rounded-md text-sm focus:ring-2 focus:ring-orange-500 focus:outline-none appearance-none border border-slate-700"
                                            style={{ background: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%2364748b' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e") right 0.5rem center/1.5em 1.5em no-repeat`}}
                                        >
                                            <option value="" disabled>-- Chọn một tùy chọn --</option>
                                            {furnitureChangeOptions.map(opt => (
                                                <option key={opt.value} value={opt.value}>{opt.display}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                            </section>
                        </>
                    )}
                    <section>
                        <h3 className="font-semibold text-slate-300 mb-2">Số lượng ảnh</h3>
                        <div className="flex items-center justify-between bg-slate-900/70 rounded-md p-2">
                            <button onClick={() => setImageCount((c: number) => Math.max(1, c - 1))} className="px-4 py-2 rounded text-xl font-bold hover:bg-slate-700">-</button>
                            <span className="text-lg font-semibold">{imageCount}</span>
                            <button onClick={() => setImageCount((c: number) => Math.min(10, c + 1))} className="px-4 py-2 rounded text-xl font-bold hover:bg-slate-700">+</button>
                        </div>
                    </section>
                </>
            )}
        </div>
    );
};

const PlanTo3dPanel: React.FC<any> = ({ sourceImage, setSourceImage, prompt, setPrompt, imageCount, setImageCount, referenceImage, setReferenceImage, planTo3dMode, setPlanTo3dMode, handleSourceImageUpload }) => {
     const handleModeChange = (mode: 'render' | 'colorize') => {
        setPlanTo3dMode(mode);
        if (mode === 'render') setPrompt('Tạo ảnh render 3D nội thất từ bản vẽ 2D này, góc nhìn eye-level, chân thực');
        else setPrompt('');
    };
    return (
        <div className="space-y-6">
            <section>
                <h3 className="font-semibold text-slate-300 mb-3">1. Tải bản vẽ 2D</h3>
                {sourceImage ? (
                    <div className='space-y-3'>
                        <ImageDropzone onImageUpload={handleSourceImageUpload} className="cursor-pointer rounded-lg"><div className='bg-black/30 rounded-lg p-2'><img src={sourceImageToDataUrl(sourceImage)} alt="Floor plan" className="w-full h-auto object-contain rounded" /></div></ImageDropzone>
                        <button onClick={() => setSourceImage(null)} className='text-red-400 hover:text-red-500 text-sm px-3 py-1.5 rounded-md hover:bg-red-500/10'>Xóa</button>
                    </div>
                ) : <ImageDropzone onImageUpload={handleSourceImageUpload} className='w-full h-40 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center text-center text-slate-400 text-sm cursor-pointer'><div><p>Kéo thả, dán, hoặc click</p><p className="text-xs mt-1 text-slate-500">PNG, JPG, WEBP</p></div></ImageDropzone>}
            </section>
            <section>
                <h3 className="font-semibold text-slate-300 mb-2">2. Chọn mục tiêu</h3>
                <div className="flex bg-slate-900/70 rounded-md p-1 space-x-1">
                    <button onClick={() => handleModeChange('render')} className={`w-1/2 py-2 text-sm rounded ${planTo3dMode === 'render' ? 'bg-orange-600 text-white font-semibold' : 'text-slate-300 hover:bg-slate-700'}`}>Tạo ảnh 3D</button>
                    <button onClick={() => handleModeChange('colorize')} className={`w-1/2 py-2 text-sm rounded ${planTo3dMode === 'colorize' ? 'bg-orange-600 text-white font-semibold' : 'text-slate-300 hover:bg-slate-700'}`}>Đổ màu mặt bằng</button>
                </div>
            </section>
            {planTo3dMode === 'render' && (
                <section>
                    <h3 className="font-semibold text-slate-300">3. Ảnh tham chiếu (Style)</h3>
                    {referenceImage ? (
                        <div className="relative group">
                            <ImageDropzone onImageUpload={setReferenceImage} className="cursor-pointer rounded-lg"><div className='bg-black/30 rounded-lg p-2'><img src={sourceImageToDataUrl(referenceImage)} alt="Reference" className="w-full h-auto object-contain rounded" /></div></ImageDropzone>
                            <button onClick={() => setReferenceImage(null)} className="absolute top-3 right-3 bg-black/60 rounded-full text-white hover:bg-black/80 p-1 opacity-0 group-hover:opacity-100 z-10"><Icon name="x-circle" className="w-5 h-5" /></button>
                        </div>
                    ) : <ImageDropzone onImageUpload={setReferenceImage} className='w-full h-32 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center text-center text-slate-400 text-sm cursor-pointer'><p>Kéo thả, dán, hoặc click</p></ImageDropzone>}
                </section>
            )}
            <section>
                <PromptInput prompt={prompt} setPrompt={setPrompt} placeholder={planTo3dMode === 'render' ? "Phòng khách hiện đại..." : "Tông màu pastel..."} />
                 <div className="mt-3 space-y-2">
                     <select onChange={(e) => setPrompt(prompt + ", " + e.target.value)} value="" className="w-full bg-slate-900/70 p-3 rounded-md text-sm focus:ring-2 focus:ring-orange-500 focus:outline-none appearance-none border border-slate-700" style={{ background: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%2364748b' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e") right 0.5rem center/1.5em 1.5em no-repeat`}}>
                        <option value="" disabled>Gợi ý</option>
                        {(planTo3dMode === 'render' ? planStylePrompts : planColorizePrompts).map(p => <option key={p} value={p}>{p}</option>)}
                      </select>
                </div>
            </section>
        </div>
    );
};

const VideoPanel: React.FC<any> = ({ sourceImage, handleSourceImageUpload, setSourceImage, prompt, setPrompt, videoModel, setVideoModel }) => {
    return (
        <div className="space-y-6">
            <section>
                <h3 className="font-semibold text-slate-300 mb-3">1. Tải ảnh nguồn</h3>
                {sourceImage ? (
                    <div className='space-y-3'>
                        <ImageDropzone onImageUpload={handleSourceImageUpload} className="cursor-pointer rounded-lg"><div className='bg-black/30 rounded-lg p-2'><img src={sourceImageToDataUrl(sourceImage)} alt="Source" className="w-full h-auto object-contain rounded" /></div></ImageDropzone>
                        <button onClick={() => setSourceImage(null)} className='text-red-400 hover:text-red-500 text-sm px-3 py-1.5 rounded-md hover:bg-red-500/10'>Xóa</button>
                    </div>
                ) : <ImageDropzone onImageUpload={handleSourceImageUpload} className='w-full h-40 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center text-center text-slate-400 text-sm cursor-pointer'><div><p>Kéo thả, dán, hoặc click</p></div></ImageDropzone>}
            </section>
            <section>
                <h3 className="font-semibold text-slate-300 mb-2">2. Chọn Model</h3>
                <select
                    value={videoModel}
                    onChange={(e) => setVideoModel(e.target.value)}
                    className="w-full bg-slate-900/70 p-3 rounded-md text-sm focus:ring-2 focus:ring-orange-500 focus:outline-none appearance-none border border-slate-700"
                    style={{ background: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%2364748b' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e") right 0.5rem center/1.5em 1.5em no-repeat`}}
                >
                    <option value="veo-3.1-fast-generate-preview">Veo 3.1 (Nhanh)</option>
                    <option value="veo-3.1-generate-preview">Veo 3.1 (Chất lượng cao)</option>
                </select>
            </section>
            <section>
                <h3 className="font-semibold text-slate-300 mb-2">3. Mô tả chuyển động</h3>
                <PromptInput prompt={prompt} setPrompt={setPrompt} placeholder="Mô tả chuyển động..."/>
                 <div className="mt-3 space-y-2">
                     <select value={videoPrompts.some(p => p.value === prompt) ? prompt : ""} onChange={(e) => setPrompt(e.target.value)} className="w-full bg-slate-900/70 p-3 rounded-md text-sm focus:ring-2 focus:ring-orange-500 focus:outline-none appearance-none border border-slate-700" style={{ background: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%2364748b' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e") right 0.5rem center/1.5em 1.5em no-repeat`}}>
                        <option value="" disabled>-- Chọn một gợi ý --</option>
                        {videoPrompts.map(p => <option key={p.display} value={p.value}>{p.display}</option>)}
                      </select>
                </div>
            </section>
        </div>
    );
};

const CanvaPanel: React.FC<any> = ({
    sourceImage, handleSourceImageUpload, setSourceImage,
    canvaObjects, setCanvaObjects, canvaObjectTransforms, setCanvaObjectTransforms,
    selectedCanvaObjectIndex, setSelectedCanvaObjectIndex, isCanvaLayoutLocked, setIsCanvaLayoutLocked,
    handleDeleteSelectedCanvaObject, handleBringToFront, handleSendToBack
}) => {

    const handleDecorUpload = async (images: SourceImage[]) => {
        if (!sourceImage) {
            alert("Vui lòng tải ảnh không gian (nền) trước khi tải ảnh decor.");
            return;
        }

        try {
            // 1. Get target aspect ratio from background image
            const bgImg = new Image();
            bgImg.src = sourceImageToDataUrl(sourceImage);
            await new Promise((resolve, reject) => {
                bgImg.onload = resolve;
                bgImg.onerror = reject;
            });
            const targetAspectRatio = bgImg.naturalWidth / bgImg.naturalHeight;

            // 2. Process each uploaded decor image to match the aspect ratio
            const processedImages = await Promise.all(images.map(img => padImageToAspectRatio(img, targetAspectRatio)));
            
            // 3. Update state with processed images
            const newTransforms: ObjectTransform[] = processedImages.map(() => ({
                x: 50, y: 50, scale: 20, rotation: 0, flipHorizontal: false, flipVertical: false
            }));

            setCanvaObjects((prev: SourceImage[]) => [...prev, ...processedImages]);
            setCanvaObjectTransforms((prev: ObjectTransform[]) => [...prev, ...newTransforms]);
            setSelectedCanvaObjectIndex(canvaObjects.length);
        } catch (error) {
            console.error("Error processing decor images:", error);
            alert("Không thể xử lý ảnh decor.");
        }
    };

    return (
        <div className="space-y-6">
            <section>
                <h3 className="font-semibold text-slate-300 mb-3">1. Tải ảnh không gian (nền)</h3>
                {sourceImage ? (
                    <div className='space-y-3'>
                        <ImageDropzone onImageUpload={handleSourceImageUpload} className="cursor-pointer rounded-lg"><div className='bg-black/30 rounded-lg p-2'><img src={sourceImageToDataUrl(sourceImage)} alt="Source" className="w-full h-auto object-contain rounded" /></div></ImageDropzone>
                        <button onClick={() => setSourceImage(null)} className='text-red-400 hover:text-red-500 text-sm px-3 py-1.5 rounded-md hover:bg-red-500/10'>Xóa</button>
                    </div>
                ) : (
                    <ImageDropzone onImageUpload={handleSourceImageUpload} className='w-full h-40 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center text-center text-slate-400 text-sm cursor-pointer'>
                        <div><p>Kéo thả, dán, hoặc click</p><p className="text-xs mt-1 text-slate-500">PNG, JPG, WEBP</p></div>
                    </ImageDropzone>
                )}
            </section>
            
            {sourceImage && (
                <section>
                    <h3 className="font-semibold text-slate-300 mb-3">2. Tải ảnh Decor (đã tách nền)</h3>
                    <ImageDropzone onImagesUpload={handleDecorUpload} multiple className='w-full h-32 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center text-center text-slate-400 text-sm cursor-pointer'>
                        <div><p>Kéo thả hoặc click để thêm</p><p className="text-xs mt-1 text-slate-500">Có thể tải lên nhiều ảnh</p></div>
                    </ImageDropzone>
                </section>
            )}

            {selectedCanvaObjectIndex !== null && (
                <section className="p-4 bg-slate-900/50 rounded-lg border border-slate-700/50 space-y-3">
                    <h3 className="font-semibold text-slate-300">Công cụ cho đối tượng đã chọn</h3>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                        <button onClick={() => handleBringToFront(selectedCanvaObjectIndex)} className="flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-slate-700 hover:bg-slate-600"><Icon name="bars-arrow-up" className="w-4 h-4" /> Lên trên</button>
                        <button onClick={() => handleSendToBack(selectedCanvaObjectIndex)} className="flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-slate-700 hover:bg-slate-600"><Icon name="bars-arrow-down" className="w-4 h-4" /> Xuống dưới</button>
                    </div>
                    <button onClick={() => handleDeleteSelectedCanvaObject()} className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-red-800/50 text-red-300 hover:bg-red-800/80"><Icon name="trash" className="w-4 h-4" /> Xóa đối tượng</button>
                </section>
            )}

            <section>
                <h3 className="font-semibold text-slate-300 mb-2">3. Bố cục</h3>
                <label className="flex items-center justify-between bg-slate-900/70 p-3 rounded-md cursor-pointer">
                    <span className="text-sm">Khóa bố cục</span>
                    <div className="relative">
                        <input type="checkbox" checked={isCanvaLayoutLocked} onChange={(e) => setIsCanvaLayoutLocked(e.target.checked)} className="sr-only peer" />
                        <div className="w-11 h-6 bg-slate-600 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-orange-600"></div>
                    </div>
                </label>
            </section>
        </div>
    );
};

const PromptGenPanel: React.FC<any> = ({ sourceImage, handleSourceImageUpload, setSourceImage }) => (
    <div className="space-y-6">
        <section>
            <h3 className="font-semibold text-slate-300 mb-3">1. Tải ảnh cần phân tích</h3>
            {sourceImage ? (
                <div className='space-y-3'>
                    <ImageDropzone onImageUpload={handleSourceImageUpload} className="cursor-pointer rounded-lg"><div className='bg-black/30 rounded-lg p-2'><img src={sourceImageToDataUrl(sourceImage)} alt="Source for prompt" className="w-full h-auto object-contain rounded" /></div></ImageDropzone>
                    <button onClick={() => setSourceImage(null)} className='text-red-400 hover:text-red-500 text-sm px-3 py-1.5 rounded-md hover:bg-red-500/10'>Xóa</button>
                </div>
            ) : (
                <ImageDropzone onImageUpload={handleSourceImageUpload} className='w-full h-40 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center text-center text-slate-400 text-sm cursor-pointer'>
                    <div><p>Kéo thả, dán, hoặc click</p><p className="text-xs mt-1 text-slate-500">PNG, JPG, WEBP</p></div>
                </ImageDropzone>
            )}
        </section>
        <section className="text-center text-sm text-slate-400 p-4 bg-slate-900/50 rounded-lg border border-slate-700/50">
            <p>Sau khi tải ảnh lên, nhấn nút "Tạo Promt" ở dưới để AI phân tích và đưa ra các gợi ý góc chụp chuyên nghiệp.</p>
        </section>
    </div>
);

const VirtualTourPanel: React.FC<any> = ({ sourceImage, handleSourceImageUpload, setSourceImage }) => (
    <div className="space-y-6">
        <section>
            <h3 className="font-semibold text-slate-300 mb-3">1. Tải ảnh khởi đầu</h3>
            {sourceImage ? (
                <div className='space-y-3'>
                    <ImageDropzone onImageUpload={handleSourceImageUpload} className="cursor-pointer rounded-lg"><div className='bg-black/30 rounded-lg p-2'><img src={sourceImageToDataUrl(sourceImage)} alt="Virtual tour start" className="w-full h-auto object-contain rounded" /></div></ImageDropzone>
                    <button onClick={() => setSourceImage(null)} className='text-red-400 hover:text-red-500 text-sm px-3 py-1.5 rounded-md hover:bg-red-500/10'>Xóa</button>
                </div>
            ) : (
                <ImageDropzone onImageUpload={handleSourceImageUpload} className='w-full h-40 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center text-center text-slate-400 text-sm cursor-pointer'>
                    <div><p>Kéo thả, dán, hoặc click</p><p className="text-xs mt-1 text-slate-500">Ảnh đầu tiên của chuyến tham quan</p></div>
                </ImageDropzone>
            )}
        </section>
         <section className="text-center text-sm text-slate-400 p-4 bg-slate-900/50 rounded-lg border border-slate-700/50">
            <p>Sử dụng các nút điều hướng trên ảnh ở khung bên phải để di chuyển camera và tạo các khung hình tiếp theo.</p>
        </section>
    </div>
);

const AutomationPanel: React.FC<any> = ({ sourceImage, handleSourceImageUpload, setSourceImage, prompt, setPrompt }) => (
    <div className="space-y-6">
        <section>
            <h3 className="font-semibold text-slate-300 mb-3">1. Tải ảnh gốc</h3>
            {sourceImage ? (
                <div className='space-y-3'>
                    <ImageDropzone onImageUpload={handleSourceImageUpload} className="cursor-pointer rounded-lg"><div className='bg-black/30 rounded-lg p-2'><img src={sourceImageToDataUrl(sourceImage)} alt="Automation source" className="w-full h-auto object-contain rounded" /></div></ImageDropzone>
                    <button onClick={() => setSourceImage(null)} className='text-red-400 hover:text-red-500 text-sm px-3 py-1.5 rounded-md hover:bg-red-500/10'>Xóa</button>
                </div>
            ) : (
                <ImageDropzone onImageUpload={handleSourceImageUpload} className='w-full h-40 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center text-center text-slate-400 text-sm cursor-pointer'>
                    <div><p>Kéo thả, dán, hoặc click</p></div>
                </ImageDropzone>
            )}
        </section>
        <section>
            <h3 className="font-semibold text-slate-300 mb-3">2. Mô tả bối cảnh chung</h3>
            <PromptInput prompt={prompt} setPrompt={setPrompt} placeholder="Ví dụ: một ngôi nhà hiện đại, ánh sáng ban ngày, ảnh thực tế..." />
        </section>
        <section className="text-center text-sm text-slate-400 p-4 bg-slate-900/50 rounded-lg border border-slate-700/50">
            <p>Quy trình sẽ tự động tạo các góc chụp khả thi từ ảnh gốc, sau đó render hàng loạt ảnh dựa trên mô tả của bạn.</p>
        </section>
    </div>
);

export const ControlPanel: React.FC<any> = (props) => {
    const { activeTab, handleGeneration, isLoading, handleStartAutomation, remainingGenerations } = props;

    const renderPanel = () => {
        switch (activeTab) {
            case 'create': return <CreatePanel {...props} />;
            case 'cameraAngle': return <CameraAnglePanel {...props} />;
            case 'edit': return <EditPanel {...props} />;
            case 'planTo3d': return <PlanTo3dPanel {...props} />;
            case 'video': return <VideoPanel {...props} />;
            case 'canva': return <CanvaPanel {...props} />;
            case 'prompt': return <PromptGenPanel {...props} />;
            case 'virtualTour': return <VirtualTourPanel {...props} />;
            case 'automation': return <AutomationPanel {...props} />;
            default: return <CreatePanel {...props} />;
        }
    };
    
    const getButtonText = () => {
        if (isLoading) return 'Đang xử lý...';
        switch (activeTab) {
            case 'create': return 'Tạo Ảnh';
            case 'cameraAngle': return 'Tạo Ảnh';
            case 'edit': return 'Chỉnh sửa';
            case 'planTo3d': return 'Tạo 3D';
            case 'video': return 'Tạo Video';
            case 'canva': return 'Kết hợp';
            case 'prompt': return 'Tạo Promt';
            case 'automation': return 'Bắt đầu';
            default: return 'Tạo';
        }
    };
    
    // Disable button for various conditions
    const isButtonDisabled = isLoading || 
        activeTab === 'virtualTour' || 
        (activeTab === 'automation' && !props.sourceImage) || 
        ((activeTab === 'prompt' || activeTab === 'video' || activeTab === 'canva') && !props.sourceImage) ||
        (remainingGenerations !== null && remainingGenerations <= 0);


    return (
        <div className="lg:col-span-4 xl:col-span-3 bg-[#1e293b] rounded-xl p-4 sm:p-5 h-[calc(100vh-220px)] min-h-[600px] flex flex-col shadow-2xl shadow-black/30 border border-slate-700/50">
            <div className="flex-grow overflow-y-auto pr-2 -mr-2 thin-scrollbar">
                {renderPanel()}
            </div>

            <div className="flex-shrink-0 pt-6">
                 <div className="flex justify-center items-center gap-2 text-sm text-slate-400 mb-3">
                    <Icon name="credit-card" className="w-5 h-5" />
                    <span>Số ảnh miễn phí còn lại:</span>
                    <span className={`font-bold ${remainingGenerations === 0 ? 'text-red-500' : 'text-orange-400'}`}>
                        {remainingGenerations === null ? '--' : remainingGenerations}
                    </span>
                </div>
                <button
                    onClick={activeTab === 'automation' ? handleStartAutomation : handleGeneration}
                    disabled={isButtonDisabled}
                    className="w-full flex items-center justify-center gap-2 font-bold text-lg py-3 px-4 rounded-lg bg-orange-600 hover:bg-orange-700 text-white disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 transform hover:scale-[1.02] shadow-lg shadow-orange-500/30"
                >
                    <Icon name={isLoading ? 'cpu-chip' : 'sparkles'} className={`w-6 h-6 ${isLoading ? 'animate-spin' : ''}`} />
                    {getButtonText()}
                </button>
            </div>
             <SocialLinks />
        </div>
    );
};
