"use client";

import { cn } from "@/lib/utils";
import { ArrowUpRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

const _AVATAR_SIZE = 96;
// ease-out-quint for entering/exiting elements
const EASE_OUT_QUINT = [0.23, 1, 0.32, 1] as const;

export interface Card {
  author?: {
    name: string;
    role: string;
    image: string;
  };
  content: string;
  id: number;
  image: string;
  title: string;
}

export interface ExpandableCardsProps {
  cardClassName?: string;
  cards: Card[];
  className?: string;
  onSelect?: (id: number | null) => void;
  selectedCard?: number | null;
}

export default function ExpandableCards({
  cards,
  selectedCard: controlledSelected,
  onSelect,
  className = "",
  cardClassName = "",
}: ExpandableCardsProps) {
  const [internalSelected, setInternalSelected] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const shouldReduceMotion = useReducedMotion();

  const selectedCard =
    controlledSelected === undefined ? internalSelected : controlledSelected;

  useEffect(() => {
    if (scrollRef.current && window.innerWidth >= 768) {
      scrollRef.current.scrollLeft = 0;
    }
  }, []);

  const handleCardClick = (id: number) => {
    if (selectedCard === id) {
      setInternalSelected(null);
      onSelect?.(null);
    } else {
      setInternalSelected(id);
      onSelect?.(id);
      // Center the clicked card in view
      const cardElement = document.querySelector(`[data-card-id="${id}"]`);
      if (cardElement && typeof cardElement.scrollIntoView === "function") {
        cardElement.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
          inline: "center",
        });
      }
    }
  };

  return (
    <div
      className={cn(
        "flex w-full flex-col gap-4 overflow-hidden",
        className
      )}
    >
      <div
        className="scrollbar-hide mx-auto flex w-full max-w-full overflow-x-auto pt-2 pb-6"
        ref={scrollRef}
        style={{
          scrollPaddingLeft: "16px",
          scrollSnapType: "x mandatory",
        }}
      >
        {cards.map((card) => (
          <motion.div
            animate={{
              width: selectedCard === card.id ? "420px" : "200px",
            }}
            className={cn(
              "relative mr-4 h-[300px] max-w-[calc(100vw-2.25rem)] shrink-0 cursor-pointer overflow-hidden rounded-2xl border bg-background shadow-lg",
              cardClassName
            )}
            data-card-id={card.id}
            key={card.id}
            layout
            style={{
              scrollSnapAlign: "start",
            }}
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : {
                    duration: 0.25,
                    ease: EASE_OUT_QUINT,
                  }
            }
          >
            <div className="relative h-full w-[170px] sm:w-[210px]">
              <img
                alt={card.title}
                className="h-full w-full object-cover"
                draggable={false}
                height={300}
                src={card.image || "/placeholder.svg"}
                width={210}
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-linear-to-b from-35% from-black/65 via-50% via-black/20 to-75% to-black/75"
              />
              <div className="absolute inset-0 flex flex-col justify-between p-5 text-white">
                <h3 className="font-bold text-xl leading-snug">
                  <button
                    aria-expanded={selectedCard === card.id}
                    className="rounded-sm text-left after:absolute after:inset-0 after:content-[''] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    onClick={() => handleCardClick(card.id)}
                    type="button"
                  >
                    {card.title}
                  </button>
                </h3>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/90">
                  {selectedCard === card.id ? "Close details" : "Inspect node"}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>
            <AnimatePresence mode="popLayout">
              {selectedCard === card.id && (
                <motion.div
                  animate={
                    shouldReduceMotion
                      ? { opacity: 1, width: "210px" }
                      : { filter: "blur(0px)", opacity: 1, width: "210px" }
                  }
                  className="absolute top-0 right-0 h-full border-l border-border bg-card text-card-foreground"
                  exit={
                    shouldReduceMotion
                      ? { opacity: 0, width: 0 }
                      : { filter: "blur(5px)", opacity: 0, width: 0 }
                  }
                  initial={
                    shouldReduceMotion
                      ? { opacity: 0, width: 0 }
                      : { filter: "blur(5px)", opacity: 0, width: 0 }
                  }
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : {
                          duration: 0.25,
                          ease: EASE_OUT_QUINT,
                          opacity: { delay: 0.1, duration: 0.2 },
                        }
                  }
                >
                  <motion.div
                    animate={
                      shouldReduceMotion
                        ? { opacity: 1, x: 0 }
                        : { filter: "blur(0px)", opacity: 1, x: 0 }
                    }
                    className="flex h-full flex-col justify-between p-8"
                    exit={
                      shouldReduceMotion
                        ? { opacity: 0, x: 20 }
                        : { filter: "blur(5px)", opacity: 0, x: 20 }
                    }
                    initial={
                      shouldReduceMotion
                        ? { opacity: 0, x: 20 }
                        : { filter: "blur(5px)", opacity: 0, x: 20 }
                    }
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { delay: 0.2, duration: 0.2, ease: EASE_OUT_QUINT }
                    }
                  >
                    <p className="text-muted-foreground text-sm leading-relaxed">
                      {card.content}
                    </p>
                    {card.author ? (
                      <div className="mt-4 flex items-center gap-3">
                        <div className="h-10 w-10 overflow-hidden rounded-full border border-border bg-primary/10">
                          <img
                            alt={card.author.name}
                            className="h-full w-full object-cover"
                            draggable={false}
                            height={40}
                            src={card.author.image}
                            width={40}
                          />
                        </div>
                        <div>
                          <p className="font-semibold text-xs text-foreground">
                            {card.author.name}
                          </p>
                          <p className="text-muted-foreground text-xs">
                            {card.author.role}
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
