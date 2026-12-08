"use client";

import { useState, useEffect, useCallback } from "react";
import { useSwipeable } from "react-swipeable";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { X, ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  getCollectionItemResources,
  getCollectionItemTextContent,
} from "@/lib/collection-item-media";
import ResourceButton from "../resource-button";
import { CollectionItem, Project } from "@/types";
import { ContentViewer } from "./content-viewer";
import { trackProjectItemOpen } from "@/lib/firebase-analytics";

interface CollectionFullscreenProps {
  item: CollectionItem;
  project: Project;
  allItems?: CollectionItem[];
  currentIndex?: number;
  onClose: () => void;
  inModal?: boolean;
  folderName?: string;
  collectionName?: string;
  onNavigate?: (index: number) => void;
}

function CollectionItemDetails({
  item,
  project,
}: {
  item: CollectionItem;
  project: Project;
}) {
  const { oneLiner, summary } = getCollectionItemTextContent(item);
  const resources = getCollectionItemResources(item);

  if (!item.label && !oneLiner && !summary && resources.length === 0) {
    return null;
  }

  return (
    <div data-testid="collection-fullscreen-details" className="space-y-6">
      {item.label ? <h2 className="text-lg font-semibold">{item.label}</h2> : null}

      {oneLiner ? (
        <p className="text-sm font-medium leading-6 text-foreground/90">{oneLiner}</p>
      ) : null}

      {summary ? (
        <p className="text-sm leading-relaxed text-muted-foreground">{summary}</p>
      ) : null}

      {resources.length > 0 ? (
        <div className="space-y-3">
          {resources.map((resource, idx) => (
            <ResourceButton key={`${resource.url}-${idx}`} resource={resource} currentProject={project} />
          ))}
        </div>
      ) : null}

      {resources.length > 0 ? (
        <div className="space-y-2 border-t pt-4">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Resources</span>
            <span className="font-medium">{resources.length}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function CollectionFullscreen({
  item,
  project,
  allItems,
  currentIndex,
  onClose,
  inModal,
  folderName,
  collectionName,
  onNavigate,
}: CollectionFullscreenProps) {
  const [showSidebar, setShowSidebar] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    trackProjectItemOpen({
      projectSlug: project.slug || project.id,
      projectTitle: project.title,
      itemId: item.id,
      itemType: item.type,
      itemLabel: item.label,
      collectionKey: collectionName,
      surface: inModal ? "project_modal_fullscreen" : "project_page_fullscreen",
      interactionType: "fullscreen_open",
    });
  }, [collectionName, inModal, item.id, item.label, item.type, project.id, project.slug, project.title]);

  // Detect mobile screen size
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768); // md breakpoint
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Swipeable handler for pull-to-dismiss on mobile
  const swipeHandlers = useSwipeable({
    onSwipedDown: () => {
      if (isMobile && showSidebar) {
        setShowSidebar(false);
      }
    },
    trackMouse: false,
    delta: 50, // Minimum swipe distance in pixels
  });

  // Navigation helpers
  const hasNavigation = allItems && allItems.length > 1 && currentIndex !== undefined && onNavigate;
  const hasPrevious = hasNavigation && currentIndex > 0;
  const hasNext = hasNavigation && currentIndex < allItems.length - 1;

  const handlePrevious = useCallback(() => {
    if (hasPrevious && onNavigate && currentIndex !== undefined) {
      onNavigate(currentIndex - 1);
    }
  }, [hasPrevious, onNavigate, currentIndex]);

  const handleNext = useCallback(() => {
    if (hasNext && onNavigate && currentIndex !== undefined) {
      onNavigate(currentIndex + 1);
    }
  }, [hasNext, onNavigate, currentIndex]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && hasPrevious) {
        handlePrevious();
      } else if (e.key === 'ArrowRight' && hasNext) {
        handleNext();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasPrevious, hasNext, currentIndex, handlePrevious, handleNext, onClose]);

  // Prevent background scrolling when fullscreen is open (only when not in modal)
  useEffect(() => {
    if (!inModal) {
      // Save the current scroll position
      const scrollY = window.scrollY;
      document.body.style.overflow = 'hidden';
      document.body.style.position = 'fixed';
      document.body.style.top = `-${scrollY}px`;
      document.body.style.width = '100%';
      
      return () => {
        // Restore scroll position and body styles
        document.body.style.overflow = '';
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.width = '';
        window.scrollTo(0, scrollY);
      };
    }
  }, [inModal]);

  // If rendered inside the Project modal, prefer absolute positioning so
  // the fullscreen view is scoped to the modal container instead of the
  // entire viewport. When `inModal` is true, parent should provide
  // `relative` positioning.
  const containerClass = inModal
    ? "absolute inset-0 z-30 bg-background flex flex-col"
    : "fixed inset-0 z-50 bg-background flex flex-col";

  return (
    <div
      className={containerClass}
      data-testid="collection-fullscreen"
      data-collection-item-id={item.id}
      data-collection-item-type={item.type}
      data-analytics-item="collection_fullscreen"
      data-analytics-item-id={item.id}
      data-analytics-item-type={item.type}
      data-analytics-item-label={item.label}
      data-analytics-project-slug={project.slug || project.id}
      data-analytics-project-title={project.title}
      data-analytics-collection-key={collectionName}
      data-analytics-surface={inModal ? "project_modal_fullscreen" : "project_page_fullscreen"}
    >
      {/* Header */}
      <div className="flex-shrink-0 flex items-center justify-between gap-2 p-4 bg-background/95 backdrop-blur border-b">
        <div className="flex min-w-0 items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close preview" className="shrink-0">
            <X className="h-5 w-5" />
          </Button>
          {(item.label || project.title) && (
            <h1 className="truncate text-base font-semibold sm:text-lg">{item.label || project.title}</h1>
          )}

          <Badge variant="secondary" className="hidden sm:inline-flex">{item.type}</Badge>
          {item.status ? (
            <Badge className="shrink-0 bg-amber-400 text-black hover:bg-amber-400">{item.status}</Badge>
          ) : null}
        </div>

        {/* Navigation controls */}
        {hasNavigation && (
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={handlePrevious}
              disabled={!hasPrevious}
              title="Previous (←)"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <span className="text-sm text-muted-foreground min-w-[60px] text-center">
              {currentIndex! + 1} / {allItems!.length}
            </span>
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={handleNext}
              disabled={!hasNext}
              title="Next (→)"
            >
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>
        )}
      </div>

      {/* Main content area */}
      <div className="flex flex-1 min-h-0 relative">
        {/* Content viewer */}
        <div className={cn(
          "flex-1 overflow-y-auto overflow-x-hidden",
          showSidebar && !isMobile && "md:pr-80"
        )}>
          <div className="min-h-full flex items-center justify-center p-4">
            <ContentViewer item={item} project={project} folderName={folderName} collectionName={collectionName} />
          </div>
        </div>

        {/* Desktop Sidebar */}
        {showSidebar && !isMobile && (
          <div className={cn(
            // When inside modal we want the sidebar to be positioned
            // absolutely within the modal content area rather than fixed
            inModal ? "absolute right-0 top-0 bottom-0 w-80" : "fixed right-0 top-0 bottom-0 w-80",
            "border-l bg-background overflow-y-auto hidden md:block"
          )}>
            <div className="p-6">
              <CollectionItemDetails item={item} project={project} />
            </div>
          </div>
        )}

        {/* Mobile Bottom Sheet */}
        {showSidebar && isMobile && (
          <>
            {/* Backdrop */}
            <div 
              className={cn(
                "md:hidden",
                inModal ? "absolute inset-0 bg-black/50 z-20" : "fixed inset-0 bg-black/50 z-40"
              )}
              onClick={() => setShowSidebar(false)}
            />
            
            {/* Bottom Sheet */}
            <div 
              {...swipeHandlers}
              className={cn(
                "md:hidden",
                inModal ? "absolute bottom-0 left-0 right-0 z-30" : "fixed bottom-0 left-0 right-0 z-50",
                "bg-background border-t rounded-t-2xl max-h-[80vh] overflow-y-auto",
                "animate-in slide-in-from-bottom duration-300"
              )}
            >
              {/* Close button */}
              <div className="flex justify-end pt-3 pb-2 px-4">
                <Button 
                  variant="ghost" 
                  size="icon"
                  onClick={() => setShowSidebar(false)}
                  className="h-8 w-8"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              
              <div className="px-6 pb-6 space-y-6">
                <CollectionItemDetails item={item} project={project} />
              </div>
            </div>
          </>
        )}

        {/* Info toggle button */}
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "z-10 bg-background/95 backdrop-blur",
            inModal ? "absolute right-4 bottom-4" : "fixed right-4 bottom-4"
          )}
          onClick={() => setShowSidebar(!showSidebar)}
        >
          {showSidebar ? "Hide" : "Show"} Info
        </Button>
      </div>
    </div>
  );
}
