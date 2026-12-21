import type { Metadata } from 'next';
import { getDishBySlug } from '@/lib/repository/dishes';
import { getPublicEnv } from '@/lib/env';
import { MapApp } from '@/components/MapApp';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ dish?: string | string[] }>;
};

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = await searchParams;
  const slug = typeof params.dish === 'string' ? params.dish : undefined;
  const siteUrl = getPublicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');

  if (!slug) {
    return {
      title: 'NoMid — Dish-First India Food Map',
      description:
        'Pan around real dish photos, read a 2-line pitch, and go straight there. No star ratings, no ads, no bloated menus.',
      openGraph: {
        title: 'NoMid — Dish-First India Food Map',
        description:
          'Iconic single dishes mapped across Bengaluru. Real photos, 2-line pitch, straight directions.',
        url: siteUrl,
        siteName: 'NoMid',
        type: 'website',
      },
    };
  }

  const dish = await getDishBySlug(slug);
  if (!dish) {
    return {
      title: 'NoMid — Dish-First India Food Map',
    };
  }

  const rawOgPath = dish.og_image_url || dish.photo_url;
  const absoluteOgUrl = rawOgPath.startsWith('http')
    ? rawOgPath
    : `${siteUrl}${rawOgPath.startsWith('/') ? '' : '/'}${rawOgPath}`;
  const shareUrl = `${siteUrl}/?dish=${encodeURIComponent(dish.slug)}`;
  const title = `${dish.dish_name} · ${dish.place_name}`;

  return {
    title: `${title} | NoMid`,
    description: dish.description,
    openGraph: {
      title,
      description: dish.description,
      url: shareUrl,
      siteName: 'NoMid',
      type: 'website',
      images: [
        {
          url: absoluteOgUrl,
          width: 600,
          height: 600,
          alt: `${dish.dish_name} at ${dish.place_name}`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: dish.description,
      images: [absoluteOgUrl],
    },
  };
}

export default async function HomePage({ searchParams }: PageProps) {
  const params = await searchParams;
  const slug = typeof params.dish === 'string' ? params.dish : undefined;
  const initialDish = slug ? await getDishBySlug(slug) : null;

  return <MapApp initialDish={initialDish} />;
}
