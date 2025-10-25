import { GoogleGenAI, Modality } from "@google/genai";
import type { GenerateContentResponse } from "@google/genai";
import type { SourceImage, ObjectTransform } from '../types';
import { dataUrlToSourceImage } from "../utils";

const API_KEY = process.env.API_KEY;

if (!API_KEY) {
  console.error("API_KEY environment variable is not set.");
}

const ai = new GoogleGenAI({ apiKey: API_KEY! });

/**
 * Extracts the base64 image data from a Gemini API response.
 * @param response - The response object from the API.
 * @returns The base64 encoded image string, or null if not found.
 */
const extractBase64Image = (response: GenerateContentResponse): string | null => {
  const partWithInlineData = response?.candidates?.[0]?.content?.parts?.find(part => part.inlineData);
  if (partWithInlineData?.inlineData) {
    return `data:${partWithInlineData.inlineData.mimeType};base64,${partWithInlineData.inlineData.data}`;
  }
  if (response?.candidates?.[0]) {
      console.warn("No image data found in the response candidate.", response.candidates[0]);
  }
  return null;
};

export const generateImages = async (
    sourceImage: SourceImage | null,
    prompt: string,
    count: number,
    referenceImage: SourceImage | null,
    aspectRatio: string = 'auto',
    imageWeight: number | 'auto' = 70
): Promise<string[]> => {
    const modelName = 'gemini-2.5-flash-image';
    const results: string[] = [];

    const parts: any[] = [];
    let finalPrompt = prompt;

    // The model expects image parts to come before the text part.
    if (sourceImage) {
        parts.push({ inlineData: { mimeType: sourceImage.mimeType, data: sourceImage.base64 } });
    }
    if (referenceImage) {
        parts.push({ inlineData: { mimeType: referenceImage.mimeType, data: referenceImage.base64 } });
    }

    if (sourceImage && referenceImage) {
        finalPrompt = `The first image is the primary subject or scene. The second image is a style reference. Generate a new image that combines the subject of the first image with the artistic style, lighting, and mood of the second image. Additional user instructions: "${prompt}"`;
    } else if (sourceImage && !referenceImage) {
        const isPerspectiveChangeRequest = 
            prompt.toLowerCase().includes('góc') ||
            prompt.toLowerCase().includes('shot') ||
            prompt.toLowerCase().includes('nhìn') ||
            prompt.toLowerCase().includes('perspective');

        const isPlanTo3dRequest = prompt.toLowerCase().includes('2d');

        if (isPerspectiveChangeRequest && !isPlanTo3dRequest) {
            finalPrompt = `This is an image modification task. Use the provided image as the primary reference for style, architecture, materials, and lighting. Your main goal is to generate a new photograph of the exact same subject but from a completely different camera angle or perspective as described in the following user request. Adhere strictly to the requested perspective. User request: "${prompt}"`;
        } else {
             if (typeof imageWeight === 'number') {
                const weightInstruction = `Use the provided image as a strong compositional and structural guide. Adhere to the overall layout, shapes, and camera angle of the source image with a strictness level of approximately ${imageWeight} out of 100. A higher number (like 90) means the result must be very structurally similar, only changing materials and lighting. A lower number (like 30) allows for more creative freedom in interpreting the forms and details.`;
                finalPrompt = `${weightInstruction} Based on that guide, generate a new image that fulfills the following user request: "${prompt}"`;
            } else { // 'auto' mode
                // When 'auto', we omit the strictness instruction and let the model decide.
                finalPrompt = `Use the provided image as a compositional and structural guide to generate a new image that fulfills the following user request: "${prompt}"`;
            }
        }
    } else if (!sourceImage && referenceImage) {
        finalPrompt = `Generate a new image based on the prompt "${prompt}", but strictly follow the artistic style, color palette, and lighting of the provided reference image.`;
    }
    
    parts.push({ text: finalPrompt });

    for (let i = 0; i < count; i++) {
        try {
            const response = await ai.models.generateContent({
                model: modelName,
                contents: { parts },
                config: { responseModalities: [Modality.IMAGE] },
            });
            const image = extractBase64Image(response);
            if (image) {
                results.push(image);
            }
        } catch (error) {
            console.error(`Failed to generate image ${i + 1}/${count}:`, error);
            throw error;
        }
    }
    return results;
};


export const editImage = async (
    sourceImage: SourceImage,
    maskImage: SourceImage,
    prompt: string,
    count: number,
    referenceImage: SourceImage | null
): Promise<string[]> => {
    const modelName = 'gemini-2.5-flash-image';
    const results: string[] = [];

    const finalPrompt = `This is an image editing task. Use the provided mask. The user wants to modify the masked (white) area. The user's request is: "${prompt}". Apply this change ONLY to the masked area, ensuring a seamless blend with the rest of the image.`;

    const parts: any[] = [
        { text: finalPrompt },
        { inlineData: { mimeType: sourceImage.mimeType, data: sourceImage.base64 } },
        { inlineData: { mimeType: maskImage.mimeType, data: maskImage.base64 } }
    ];

    for (let i = 0; i < count; i++) {
        try {
            const response = await ai.models.generateContent({
                model: modelName,
                contents: { parts },
                config: { responseModalities: [Modality.IMAGE] },
            });
            const image = extractBase64Image(response);
            if (image) {
                results.push(image);
            }
        } catch (error) {
            console.error(`Failed to edit image ${i + 1}/${count}:`, error);
            throw error;
        }
    }
    return results;
};

export const generateVideo = async (
    sourceImage: SourceImage,
    prompt: string,
    videoModel: 'veo-3.1-fast-generate-preview' | 'veo-3.1-generate-preview',
    setLoadingMessage: (message: string) => void
): Promise<string> => {
    const videoAI = new GoogleGenAI({ apiKey: API_KEY! });
    let operation = await videoAI.models.generateVideos({
        model: videoModel,
        prompt: prompt,
        image: {
            imageBytes: sourceImage.base64,
            mimeType: sourceImage.mimeType,
        },
        config: {
            numberOfVideos: 1,
            resolution: '720p',
            aspectRatio: '16:9'
        }
    });

    let checks = 0;
    while (!operation.done) {
        checks++;
        const seconds = checks * 10;
        setLoadingMessage(`Đang tạo video... (${seconds}s)`);
        await new Promise(resolve => setTimeout(resolve, 10000));
        operation = await videoAI.operations.getVideosOperation({ operation: operation });
    }

    const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
    if (!downloadLink) throw new Error("Video generation succeeded but no download link was found.");
    
    const response = await fetch(`${downloadLink}&key=${API_KEY}`);
    const blob = await response.blob();
    return URL.createObjectURL(blob);
};

export const mergeImages = async (
    sourceImage1: SourceImage,
    sourceImage2: SourceImage,
    prompt: string,
    count: number
): Promise<string[]> => {
    const modelName = 'gemini-2.5-flash-image';
    const results: string[] = [];
    const parts: any[] = [
        { text: prompt },
        { inlineData: { mimeType: sourceImage1.mimeType, data: sourceImage1.base64 } },
        { inlineData: { mimeType: sourceImage2.mimeType, data: sourceImage2.base64 } }
    ];

    for (let i = 0; i < count; i++) {
        try {
            const response = await ai.models.generateContent({
                model: modelName,
                contents: { parts },
                config: { responseModalities: [Modality.IMAGE] },
            });
            const image = extractBase64Image(response);
            if (image) {
                results.push(image);
            }
        } catch (error) {
            console.error(`Failed to merge image ${i + 1}/${count}:`, error);
            throw error;
        }
    }
    return results;
};

export const generatePromptFromImage = async (sourceImage: SourceImage): Promise<string> => {
    const modelName = 'gemini-2.5-flash';
    const prompt = "Analyze this architectural image and describe it in a detailed, single-sentence prompt for an AI image generator. Focus on style, materials, lighting, and environment. For example: 'A realistic photograph of a modern minimalist house with concrete walls and large glass windows, nestled in a pine forest during a misty morning, featuring soft, diffused natural light.'";
    
    const response = await ai.models.generateContent({
        model: modelName,
        contents: { parts: [{ inlineData: { mimeType: sourceImage.mimeType, data: sourceImage.base64 } }, { text: prompt }] },
    });
    return response.text;
};

export const generatePromptFromKeywords = async (keywords: string): Promise<string> => {
    const modelName = 'gemini-2.5-flash';
    const prompt = `Based on the following keywords, create a detailed, single-sentence prompt for an AI image generator to create architectural imagery. Keywords: "${keywords}"`;
    
    const response = await ai.models.generateContent({ model: modelName, contents: prompt });
    return response.text;
};


export const placeAndRenderFurniture = async (
    backgroundImage: SourceImage,
    placements: { image: SourceImage, transform: ObjectTransform }[],
    count: number
): Promise<string[]> => {
    const modelName = 'gemini-2.5-flash-image';
    const prompt = "Combine the following images. The first image is the background. The other images are furniture or decor items. Place the furniture realistically into the background scene. Maintain a consistent style and lighting.";

    const parts: any[] = [{ text: prompt }];
    parts.push({ inlineData: { mimeType: backgroundImage.mimeType, data: backgroundImage.base64 } });
    placements.forEach(p => {
        parts.push({ inlineData: { mimeType: p.image.mimeType, data: p.image.base64 } });
    });

    const results: string[] = [];
    for (let i = 0; i < count; i++) {
        try {
            const response = await ai.models.generateContent({
                model: modelName,
                contents: { parts },
                config: { responseModalities: [Modality.IMAGE] },
            });
            const image = extractBase64Image(response);
            if (image) {
                results.push(image);
            }
        } catch (error) {
            console.error(`Failed to render canva mix image ${i + 1}/${count}:`, error);
            throw error;
        }
    }
    return results;
};


export const generateArchitecturalPrompts = async (sourceImage: SourceImage): Promise<string> => {
    const modelName = 'gemini-2.5-flash';
    const prompt = `You are an expert architectural photographer analyzing an image. Your task is to generate a list of 20 diverse and professional photography prompts inspired by the provided image. The prompts must be in Vietnamese.

    Structure the output under the following specific categories, exactly as written, including the parentheses:
    - Góc toàn cảnh (thể hiện quy mô, bối cảnh, phản chiếu, ánh sáng tự nhiên)
    - Góc trung cảnh (thể hiện con người trong không gian kiến trúc)
    - Góc cận cảnh công trình (chi tiết vật liệu, ánh sáng, cấu trúc)

    Each prompt must be a single, concise line. Do not number the prompts. Do not use hyphens or bullet points. Do not add any introductory or concluding text. Only output the categorized list of prompts.`;

    const response = await ai.models.generateContent({
        model: modelName,
        contents: { parts: [{ inlineData: { mimeType: sourceImage.mimeType, data: sourceImage.base64 } }, { text: prompt }] },
    });
    return response.text;
};

export const upscaleImage = async (sourceImage: SourceImage, targetResolution: '2K' | '4K' | '8K'): Promise<string | null> => {
    const modelName = 'gemini-2.5-flash-image'; 
    const prompt = `Upscale this image to a higher resolution, enhancing details and sharpness without altering the content or style. The target quality is ${targetResolution}. Make it extremely detailed and photorealistic.`;
    
    const response = await ai.models.generateContent({
        model: modelName,
        contents: { parts: [{ inlineData: { mimeType: sourceImage.mimeType, data: sourceImage.base64 } }, { text: prompt }] },
        config: { responseModalities: [Modality.IMAGE] },
    });
    return extractBase64Image(response);
};

export const generateVirtualTourFrame = async (sourceImage: SourceImage, direction: string): Promise<string | null> => {
    const modelName = 'gemini-2.5-flash-image';
    const prompt = `This is a frame from a virtual tour. Generate the very next frame as if the camera moves slightly in the direction of '${direction}'. The change should be small and smooth to create a seamless transition. Maintain the exact same architectural style, lighting, and atmosphere. Do not change any objects.`;

    const response = await ai.models.generateContent({
        model: modelName,
        contents: { parts: [{ inlineData: { mimeType: sourceImage.mimeType, data: sourceImage.base64 } }, { text: prompt }] },
        config: { responseModalities: [Modality.IMAGE] },
    });
    return extractBase64Image(response);
};

export const generateClayRender = async (sourceImage: SourceImage): Promise<string | null> => {
    const modelName = 'gemini-2.5-flash-image';
    const prompt = "Convert this architectural image into a simplified, photorealistic clay render. The result should be monochrome (shades of grey, black, and white) and focus only on the 3D form, geometry, and shadows. Remove all text, dimensions, annotations, hatching, arrows, and distracting 2D elements. The output must be a clean, untextured 3D model representation.";
    
    const response = await ai.models.generateContent({
        model: modelName,
        contents: { parts: [{ inlineData: { mimeType: sourceImage.mimeType, data: sourceImage.base64 } }, { text: prompt }] },
        config: { responseModalities: [Modality.IMAGE] },
    });
    return extractBase64Image(response);
};

export const generateHandDrawnSketch = async (sourceImage: SourceImage): Promise<string | null> => {
    const modelName = 'gemini-2.5-flash-image';
    const prompt = "Convert this architectural image into a clean, black and white, hand-drawn sketch. The result should look like it was drawn with a pen on paper, focusing only on the main lines and contours. Remove all colors, textures, shadows, text, dimensions, and annotations. The output must be a simple line drawing.";
    
    const response = await ai.models.generateContent({
        model: modelName,
        contents: { parts: [{ inlineData: { mimeType: sourceImage.mimeType, data: sourceImage.base64 } }, { text: prompt }] },
        config: { responseModalities: [Modality.IMAGE] },
    });
    return extractBase64Image(response);
};