

import React from 'react';
import { AspectRatio } from '../types';
import { ASPECT_RATIO_OPTIONS, ASPECT_RATIO_LABELS } from '../constants';

interface ImageGeneratorFormProps {
  prompt: string;
  setPrompt: (prompt: string) => void;
  aspectRatio: AspectRatio;
  setAspectRatio: (aspectRatio: AspectRatio) => void;
  isLoading: boolean;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}

const ImageGeneratorForm: React.FC<ImageGeneratorFormProps> = ({
  prompt,
  setPrompt,
  aspectRatio,
  setAspectRatio,
  isLoading,
  onSubmit,
}) => {
  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div>
        <label htmlFor="prompt" className="block text-sm font-medium text-gray-300 mb-2">
          Architectural Prompt
        </label>
        <textarea
          id="prompt"
          name="prompt"
          rows={4}
          className="w-full bg-gray-800 border border-gray-600 rounded-lg shadow-sm focus:ring-teal-500 focus:border-teal-500 text-gray-200 p-3 transition duration-200 placeholder:text-gray-500"
          placeholder="e.g., A minimalist glass house in a forest, at sunrise"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          required
        />
      </div>

      <div>
        <label htmlFor="aspect-ratio" className="block text-sm font-medium text-gray-300 mb-2">
          Aspect Ratio
        </label>
        <select
          id="aspect-ratio"
          name="aspect-ratio"
          className="w-full bg-gray-800 border border-gray-600 rounded-lg shadow-sm focus:ring-teal-500 focus:border-teal-500 text-gray-200 p-3 transition duration-200"
          value={aspectRatio}
          onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
        >
          {/* FIX: Replaced `Object.values(AspectRatio)` with `ASPECT_RATIO_OPTIONS` because `AspectRatio` is a type, not a value. Also used `ASPECT_RATIO_LABELS` for display. */}
          {ASPECT_RATIO_OPTIONS.map((ratio) => (
            <option key={ratio} value={ratio}>
              {ASPECT_RATIO_LABELS[ratio]}
            </option>
          ))}
        </select>
      </div>
      
      <button
        type="submit"
        disabled={isLoading || !prompt.trim()}
        className="w-full flex justify-center items-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500 focus:ring-offset-gray-900 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300"
      >
        {isLoading ? 'Generating...' : 'Generate Image'}
      </button>
    </form>
  );
};

export default ImageGeneratorForm;
