import { useEffect, useState } from "react";
import {
  CalendarDays,
  MapPin,
  Clock3,
  Plane,
  Building2,
  Bus,
  Compass,
  Coffee,
} from "lucide-react";

import api from "../services/api";
import "./ClientItinerary.css";

const activityIcons = {
  Flight: Plane,
  "Hotel Check-in": Building2,
  "Hotel Check-out": Building2,
  Transport: Bus,
  Ziyarat: Compass,
  Activity: Compass,
  "Free Time": Coffee,
};

function formatTime(value) {
  if (!value) return "";

  const [hours, minutes] = String(value).split(":");
  const hour = Number(hours);

  if (!Number.isFinite(hour) || hour < 0 || hour > 23) {
    return String(value);
  }

  return `${hour % 12 || 12}:${minutes || "00"} ${
    hour >= 12 ? "PM" : "AM"
  }`;
}

function formatDate(value) {
  if (!value) return "To be confirmed";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function ClientItinerary() {
  const [itineraries, setItineraries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    api.get("/method/al_wafd.api.travel_itinerary.my_itineraries")
      .then((response) => {
        if (active) {
          const result = response.data.message;
          setItineraries(Array.isArray(result) ? result : []);
        }
      })
      .catch(() => {
        if (active) {
          setError("Unable to load your travel itinerary.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="aw-itinerary">

      <div className="aw-itinerary-heading">
        <h2>My Travel Itinerary</h2>
        <p>Your day-by-day travel schedule.</p>
      </div>

      {loading ? (
        <div className="aw-itinerary-empty">
          Loading itinerary...
        </div>
      ) : error ? (
        <div className="aw-itinerary-empty" role="alert">
          {error}
        </div>
      ) : itineraries.length === 0 ? (
        <div className="aw-itinerary-empty">
          Your itinerary will appear here once published
          by the Al Wafd team.
        </div>
      ) : (
        itineraries.map((itinerary) => (
          <article
            className="aw-itinerary-card"
            key={itinerary.booking}
          >

            <div className="aw-itinerary-banner">
              <div className="aw-itinerary-banner-icon">
                <Plane size={26} />
              </div>

              <div>
                <span className="aw-itinerary-reference">
                  {itinerary.booking}
                </span>

                <h3>{itinerary.destination || "Travel Itinerary"}</h3>

                <p>
                  {formatDate(itinerary.departure_date)}
                  {" — "}
                  {formatDate(itinerary.return_date)}
                </p>
              </div>

              <span className="aw-itinerary-published">
                Published
              </span>
            </div>

            <div className="aw-itinerary-days">

              {(itinerary.days || []).map((day) => (
                <div
                  className="aw-itinerary-day"
                  key={day.day_number}
                >

                  <div className="aw-itinerary-day-heading">
                    <CalendarDays size={20} />

                    <div>
                      <h4>
                        Day {String(day.day_number).padStart(2, "0")}
                      </h4>

                      <span>{formatDate(day.service_date)}</span>
                    </div>
                  </div>

                  <div className="aw-itinerary-activities">

                    {(day.activities || []).map((activity, index) => {
                      const Icon =
                        activityIcons[activity.activity_type] ||
                        Compass;

                      return (
                        <div
                          className="aw-itinerary-activity"
                          key={index}
                        >

                          <div className="aw-itinerary-activity-icon">
                            <Icon size={20} />
                          </div>

                          <div className="aw-itinerary-activity-content">

                            <span className="aw-itinerary-type">
                              {activity.activity_type}
                            </span>

                            <h5>{activity.activity_title}</h5>

                            {(activity.start_time || activity.end_time) && (
                              <div className="aw-itinerary-detail">
                                <Clock3 size={14} />

                                {activity.start_time
                                  ? formatTime(activity.start_time)
                                  : "Until"}

                                {activity.end_time && (
                                  <>
                                    {activity.start_time ? " — " : " "}
                                    {formatTime(activity.end_time)}
                                  </>
                                )}
                              </div>
                            )}

                            {activity.location && (
                              <div className="aw-itinerary-detail">
                                <MapPin size={14} />
                                {activity.location}
                              </div>
                            )}

                            {activity.service_provider && (
                              <p className="aw-itinerary-provider">
                                Provider: {activity.service_provider}
                              </p>
                            )}

                            {activity.description && (
                              <p className="aw-itinerary-description">
                                {activity.description}
                              </p>
                            )}

                          </div>
                        </div>
                      );
                    })}

                  </div>
                </div>
              ))}

            </div>

          </article>
        ))
      )}

    </section>
  );
}
