import React, { useState, useEffect, useRef } from 'react';
import { bookService } from '../api/bookService';
import { BookOpen } from 'lucide-react';

interface BookCoverPreviewProps {
  title: string;
  author?: string;
  size?: 'sm' | 'md' | 'lg';
  lazy?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'w-11 h-16 rounded-lg',
  md: 'w-14 h-20 rounded-xl',
  lg: 'w-20 h-28 rounded-xl',
};

export const BookCoverPreview: React.FC<BookCoverPreviewProps> = ({
  title,
  author,
  size = 'md',
  lazy = true,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(!lazy);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (!lazy || isVisible) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '120px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [lazy, isVisible]);

  useEffect(() => {
    if (!isVisible) return;
    const cleanTitle = (title || '').trim();
    if (!cleanTitle) {
      setCoverUrl(null);
      setImgFailed(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setImgFailed(false);

    bookService
      .getBookCover(cleanTitle, author)
      .then((url) => {
        if (!cancelled) {
          setCoverUrl(url);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isVisible, title, author]);

  return (
    <div
      ref={containerRef}
      className={`${SIZE_CLASSES[size]} shrink-0 overflow-hidden border border-slate-200 bg-gradient-to-br from-slate-100 via-slate-50 to-emerald-50/60 flex items-center justify-center relative shadow-xs ${className}`}
    >
      {coverUrl && !imgFailed ? (
        <img
          src={coverUrl}
          alt={`${title} cover`}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : loading ? (
        <div className="w-full h-full animate-pulse bg-slate-200/70" />
      ) : (
        <div className="flex flex-col items-center justify-center p-1 text-center text-slate-400">
          <BookOpen className={size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} />
        </div>
      )}
    </div>
  );
};
