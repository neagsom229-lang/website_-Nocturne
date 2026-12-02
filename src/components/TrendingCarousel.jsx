import { useState, useEffect, useRef } from "react";

const VISIBLE = 5;
const HALF = Math.floor(VISIBLE / 2);

export default function TrendingCarousel({ movies, trendingTV, loading, onSelect }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartX = useRef(0);
  const carouselRef = useRef(null);

  // Auto-play interval
  useEffect(() => {
    if (loading || movies.length === 0 || trendingTV.length === 0) return;
    const interval = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % VISIBLE);
    }, 8000);
    return () => clearInterval(interval);
  }, [movies.length, trendingTV.length, loading]);

  // Drag handling
  useEffect(() => {
    const element = carouselRef.current;
    if (!element) return;

    const handleDragStart = (e) => {
      setIsDragging(true);
      dragStartX.current = e.clientX;
    };

    const handleDragEnd = () => {
      setIsDragging(false);
    };

    const handleDrag = (e) => {
      if (!isDragging) return;
      const delta = e.clientX - dragStartX.current;
      if (Math.abs(delta) > 50) {
        setActiveIndex((prev) => {
          if (delta > 0) return (prev - 1 + VISIBLE) % VISIBLE;
          return (prev + 1) % VISIBLE;
        });
        dragStartX.current = e.clientX;
      }
    };

    element.addEventListener("mousedown", handleDragStart);
    window.addEventListener("mouseup", handleDragEnd);
    window.addEventListener("mousemove", handleDrag);

    return () => {
      element.removeEventListener("mousedown", handleDragStart);
      window.removeEventListener("mouseup", handleDragEnd);
      window.removeEventListener("mousemove", handleDrag);
    };
  }, [activeIndex]);

  return (
    <>
      <h2 className="section-header" style={{ margin: "16px 0 8px", color: "var(--tp-text)", fontSize: 14, fontWeight: 600 }}>
        {movies && movies.length > 0 ? "Trending Movies" : "Trending TV Shows"}
      </h2>
      <div
        ref={carouselRef}
        className="carousel__container"
        role="region"
        aria-roledescription="carousel"
        aria-label={activeIndex === 0 ? "Trending movies" : "Trending TV shows"}
      >
        {/* Movies Carousel */}
        {movies && movies.length > 0 && (
          <div
            className={`carousel__track{${
              isDragging ? " carousel__track--dragging" : ""
            }}`}
            role="listbox"
          >
            {movies
              .slice(activeIndex * HALF, (activeIndex + 1) * HALF)
              .map((movie, i) => (
                <div
                  key={movie.id}
                  className="carousel__item"
                  role="option"
                  aria-selected={i === HALF - 1}
                  tabIndex={0}
                  onMouseEnter={() => setActiveIndex(i + activeIndex * HALF)}
                  style={{ borderColor: "var(--tp-accent)" }}
                >
                  <a
                    href="/music/:id"
                    className="carousel__link"
                    style={{ textDecoration: "none", color: "inherit" }}
                  >
                    <img
                      src={movie.poster_path
                        ? `https://image.tmdb.org/t/p/w200${movie.poster_path}`
                        : "/placeholder.svg"}
                      alt={movie.title || movie.name}
                      className="carousel__poster"
                      onError={(e) => (e.target.src = "/placeholder.svg")}
                    />
                    <div className="carousel__rating-badge">
                      {movie.vote_average ? (
                        `${Math.round(movie.vote_average * 2) / 2}+`
                      ) : null}
                    </div>
                  </a>
                </div>
              ))}
            {movies.length > VISIBLE && (
              <button
                className="carousel__nav-btn carousel__nav-btn--left"
                onClick={() =>
                  setActiveIndex((prev) => (prev - 1 + VISIBLE) % VISIBLE)
                }
                aria-label="Previous slide"
                disabled={activeIndex === 0}
              >
                ←
              </button>
            )}
            {movies.length > VISIBLE && (
              <button
                className="carousel__nav-btn carousel__nav-btn--right"
                onClick={() =>
                  setActiveIndex((prev) => (prev + 1) % VISIBLE)
                }
                aria-label="Next slide"
                disabled={movies.length - VISIBLE <= (activeIndex + 1) * HALF}
              >
                →
              </button>
            )}
          </div>
        )}

        {/* TV Shows Carousel (below movies) */}
        {trendingTV && trendingTV.length > 0 && (
          <div
            className="carousel__track"
            role="listbox"
            style={{ marginTop: "24px", borderTop: "1px solid var(--tp-line)", paddingTop: "16px" }}
          >
            {trendingTV
              .slice(activeIndex * HALF, (activeIndex + 1) * HALF)
              .map((show, i) => (
                <div
                  key={show.id}
                  className="carousel__item"
                  role="option"
                  aria-selected={i === HALF - 1}
                  style={{ borderColor: "var(--tp-line)" }}
                >
                  <img
                    src={show.poster_path
                      ? `https://image.tmdb.org/t/p/w200${show.poster_path}`
                      : "/placeholder.svg"}
                    alt={show.name}
                    className="carousel__poster"
                    onError={(e) => (e.target.src = "/placeholder.svg")}
                  />
                  <div className="carousel__rating-badge">
                    {show.vote_average ? (
                      `${Math.round(show.vote_average * 2) / 2}+`
                    ) : null}
                  </div>
                </div>
              ))}
            {trendingTV.length > VISIBLE && (
              <button
                className="carousel__nav-btn carousel__nav-btn--left"
                onClick={() =>
                  setActiveIndex((prev) => (prev - 1 + VISIBLE) % VISIBLE)
                }
                aria-label="Previous TV slide"
                disabled={activeIndex === 0}
              >
                ←
              </button>
            )}
            {trendingTV.length > VISIBLE && (
              <button
                className="carousel__nav-btn carousel__nav-btn--right"
                onClick={() =>
                  setActiveIndex((prev) => (prev + 1) % VISIBLE)
                }
                aria-label="Next TV slide"
                disabled={trendingTV.length - VISIBLE <= (activeIndex + 1) * HALF}
              >
                →
              </button>
            )}
          </div>
        )}

        {/* Empty state */}
        {(!movies || movies.length === 0) && (!trendingTV || trendingTV.length === 0) && (
          <div
            className="empty-state"
            style={{
              padding: "48px 24px",
              textAlign: "center",
              color: "var(--tp-mute)",
            }}
          >
            <svg
              width={48}
              height={48}
              style={{ opacity: 0.3, margin: "0 auto 16px" }}
            >
              <path
                d="M17.5 10.5c-.66 0-1.2-.55-1.2-1.2v-5c0-.66.55-1.2 1.2-1.2h5c.66 0 1.2.55 1.2 1.2v5c0 .66-.55 1.2-1.2 1.2h-5zM12 3.5c-.83 0-1.5.67-1.5 1.5v5c0 .83.67 1.5 1.5 1.5h5c .83 0 1.5-.67 1.5-1.5v-5c0-.83-.67-1.5-1.5-1.5h-5zM12 4a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"
              />
            </svg>
            <p
              style={{
                fontSize: 14,
                color: "var(--tp-mute)",
              }}
            >
              {movies && movies.length === 0
                ? "No movies available"
                : "No TV shows available"}
            </p>
          </div>
        )}
      </div>
    </>
  );
}