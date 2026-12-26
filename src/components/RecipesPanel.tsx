import React, { useState } from 'react';
import { Check, Clock, Search, Sparkles, Wand2 } from 'lucide-react';
import {
  filterRecipes,
  MOTION_RECIPES,
  RECIPE_CATEGORIES,
  type MotionRecipe,
  type RecipeCategory,
} from '../engine/recipes';
import type { Layer } from '../engine/types';

interface RecipesPanelProps {
  activeLayer: Layer | null;
  projectDuration: number;
  onApplyRecipe: (recipe: MotionRecipe) => void;
}

export const RecipesPanel: React.FC<RecipesPanelProps> = ({
  activeLayer,
  projectDuration,
  onApplyRecipe,
}) => {
  const [category, setCategory] = useState<RecipeCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [justAppliedId, setJustAppliedId] = useState<string | null>(null);

  const recipes = filterRecipes(searchQuery, category);

  const handleApply = (recipe: MotionRecipe) => {
    onApplyRecipe(recipe);
    setJustAppliedId(recipe.id);
    setTimeout(() => {
      setJustAppliedId(null);
    }, 1800);
  };

  return (
    <div data-testid="recipes-panel" className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#EEF2F7]">
          <Wand2 className="w-3.5 h-3.5 text-[#23E2B8]" />
          <span>Motion Recipes</span>
        </div>
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#121A2B] text-[#93A3BD] border border-[#23314C]">
          Choreography Presets
        </span>
      </div>

      {/* Target layer indicator */}
      <div className="p-2.5 rounded-xl bg-[#090D16] border border-[#23314C] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
          <div>
            <span className="text-[10px] text-[#93A3BD] block">Target Layer</span>
            <span className="text-[11px] font-semibold text-[#EEF2F7]">
              {activeLayer ? activeLayer.name : 'No layer selected'}
            </span>
          </div>
        </div>
        {!activeLayer && (
          <span className="text-[10px] text-[#F59E22]">Select a layer to apply</span>
        )}
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          data-testid="recipes-search-input"
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search recipes (e.g. pop, drift, slam)..."
          className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] placeholder-[#64748B] focus:outline-none focus:border-[#23E2B8]"
        />
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {RECIPE_CATEGORIES.map((cat) => {
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              data-testid={`recipe-cat-${cat.id}`}
              onClick={() => setCategory(cat.id)}
              className={`h-6 px-2.5 rounded-full text-[10px] font-medium whitespace-nowrap transition-colors border ${
                active
                  ? 'bg-[#23E2B8]/15 border-[#23E2B8] text-[#23E2B8]'
                  : 'bg-[#090D16] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Recipe Cards */}
      <div className="space-y-2.5">
        {recipes.map((recipe) => {
          const isApplied = justAppliedId === recipe.id;
          return (
            <div
              key={recipe.id}
              data-testid={`recipe-card-${recipe.id}`}
              className="p-3 rounded-xl bg-[#090D16] border border-[#23314C] hover:border-[#384869] transition-all space-y-2 group"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="px-2 py-0.5 rounded text-[9px] font-bold tracking-wider uppercase"
                    style={{
                      backgroundColor: `${recipe.accent}20`,
                      color: recipe.accent,
                      border: `1px solid ${recipe.accent}40`,
                    }}
                  >
                    {recipe.badge}
                  </span>
                  <span className="text-xs font-semibold text-[#EEF2F7] group-hover:text-[#23E2B8] transition-colors">
                    {recipe.name}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-[10px] text-[#93A3BD] font-mono">
                  <Clock className="w-3 h-3 text-[#64748B]" />
                  <span>{recipe.duration}s</span>
                </div>
              </div>

              <p className="text-[11px] text-[#93A3BD] leading-relaxed">
                {recipe.description}
              </p>

              <button
                type="button"
                data-testid={`apply-recipe-${recipe.id}`}
                disabled={!activeLayer}
                onClick={() => handleApply(recipe)}
                className={`w-full h-7 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm ${
                  isApplied
                    ? 'bg-[#10B981] text-white'
                    : 'bg-[#121A2B] hover:bg-[#23E2B8] border border-[#23314C] hover:border-[#23E2B8] text-[#EEF2F7] hover:text-[#090D16] disabled:opacity-40 disabled:pointer-events-none'
                }`}
              >
                {isApplied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Applied to Layer!</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-3 h-3 text-[#23E2B8] group-hover:text-[#090D16]" />
                    <span>Apply Choreography</span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
