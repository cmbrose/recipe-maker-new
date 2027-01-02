'use client';

import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ClickableTag } from '@/components/shared/ClickableTag';
import type { RecipeDto } from '@/types/recipe';

interface RecipeCardProps {
    recipe: RecipeDto;
}

export function RecipeCard({ recipe }: RecipeCardProps) {
    return (
        <Card className="h-full hover:shadow-lg transition-shadow">
            <Link href={`/recipes/${recipe.id}`}>
                <CardHeader>
                    <CardTitle className="line-clamp-2 break-words">{recipe.name}</CardTitle>
                    <CardDescription className="flex gap-2 flex-wrap">
                        {recipe.prepTime && <span>Prep: {recipe.prepTime}</span>}
                        {recipe.cookTime && <span>Cook: {recipe.cookTime}</span>}
                        {recipe.totalTime && <span>Total: {recipe.totalTime}</span>}
                        {recipe.servings && <span>Serves: {recipe.servings}</span>}
                    </CardDescription>
                </CardHeader>
            </Link>
            {recipe.previewUrl && (
                <div className="aspect-video relative overflow-hidden rounded-t-lg">
                    <img
                        src={recipe.previewUrl}
                        alt={recipe.name}
                        className="object-cover w-full h-full"
                    />
                </div>
            )}
            {recipe.tags && recipe.tags.length > 0 && (
                <CardContent>
                    <div className="flex gap-1 flex-wrap">
                        {recipe.tags.slice(0, 3).map((tag) => (
                            <ClickableTag
                                key={tag}
                                tag={tag}
                                onClick={(e) => e.stopPropagation()}
                            />
                        ))}
                        {recipe.tags.length > 3 && (
                            <Badge variant="outline" className="text-xs">
                                +{recipe.tags.length - 3}
                            </Badge>
                        )}
                    </div>
                </CardContent>
            )}
        </Card>
    );
}