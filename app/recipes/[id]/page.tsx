"use client";

import { useParams, useRouter } from "next/navigation";
import { useRecipeStore } from "@/store/useRecipeStore";
import { RecipeEditorForm } from "@/components/recipes/RecipeEditorForm";
import { Button } from "@/components/ui/button";

export default function RecipeDetailEditPage() {
  const params = useParams();
  const router = useRouter();
  const recipe = useRecipeStore((s) =>
    s.recipes.find((r) => r.id === String(params.id))
  );

  if (!recipe) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <p className="text-slate-500">Recipe not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => router.push("/recipes")}>
          Back to Recipes
        </Button>
      </div>
    );
  }

  return <RecipeEditorForm recipe={recipe} />;
}
