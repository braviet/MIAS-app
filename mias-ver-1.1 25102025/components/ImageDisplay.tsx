
import React from 'react';
import BuildingIcon from './icons/BuildingIcon';
import SpinnerIcon from './icons/SpinnerIcon';

interface ImageDisplayProps {
  isLoading: boolean;
  error: string | null;
  generatedImage: string | null;
}

const ImageDisplay: React.FC<ImageDisplayProps> = ({ isLoading, error, generatedImage }) => {
  const getAspectRatioClass = (imageSrc: string | null): string => {
    if (!imageSrc) return 'aspect-square';
    // This is a simplified way to determine aspect ratio based on the image properties once loaded.
    // However, for consistency with selection, we can't do this easily.
    // Instead we can rely on the container to handle it via object-contain.
    return 'w-full h-full';
  };

  return (
    <div className="w-full aspect-square bg-gray-800/50 rounded-lg border-2 border-dashed border-gray-600 flex items-center justify-center p-4 transition-all duration-300 relative overflow-hidden">
      {isLoading && (
        <div className="absolute inset-0 bg-gray-900 bg-opacity-75 flex flex-col items-center justify-center z-10">
          <SpinnerIcon className="w-12 h-12 text-teal-500 animate-spin" />
          <p className="mt-4 text-gray-300">Generating your vision...</p>
        </div>
      )}
      
      {error && !isLoading && (
         <div className="text-center text-red-400">
           <p className="font-semibold">An Error Occurred</p>
           <p className="text-sm">{error}</p>
         </div>
      )}

      {!isLoading && !error && !generatedImage && (
        <div className="text-center text-gray-500">
          <BuildingIcon className="w-16 h-16 mx-auto" />
          <p className="mt-2 text-lg">Your generated image will appear here</p>
        </div>
      )}

      {generatedImage && !isLoading && !error && (
        <img
          src={generatedImage}
          alt="Generated architectural design"
          className="object-contain w-full h-full rounded-md transition-opacity duration-500 opacity-0"
          onLoad={(e) => e.currentTarget.classList.remove('opacity-0')}
        />
      )}
    </div>
  );
};

export default ImageDisplay;
