import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, Loader2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useMeetings, useSessions, useYears } from "@/lib/queries";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
        {label}
      </span>
      {children}
    </label>
  );
}

export function SessionPicker({
  initialView = "laps",
}: {
  initialView?: "laps" | "optimizer";
}) {
  const navigate = useNavigate();
  const years = useYears();
  const [year, setYear] = useState<number>();
  const [meetingKey, setMeetingKey] = useState<number>();
  const [sessionKey, setSessionKey] = useState<number>();

  useEffect(() => {
    if (year === undefined && years.data && years.data.length > 0) {
      setYear(years.data[0]);
    }
  }, [years.data, year]);

  const meetings = useMeetings(year);

  useEffect(() => {
    if (meetings.data && meetings.data.length > 0) {
      setMeetingKey(meetings.data[0].meeting_key);
    }
  }, [meetings.data]);

  const sessions = useSessions(meetingKey);

  useEffect(() => {
    if (sessions.data && sessions.data.length > 0) {
      const preferred =
        sessions.data.find((session) => session.session_type === "Race") ??
        sessions.data[0];
      setSessionKey(preferred.session_key);
    }
  }, [sessions.data]);

  const selectedMeeting = meetings.data?.find(
    (meeting) => meeting.meeting_key === meetingKey,
  );

  const open = () => {
    if (sessionKey === undefined) return;
    void navigate({
      to: "/sessions/$sessionKey",
      params: { sessionKey: String(sessionKey) },
      search: { view: initialView },
    });
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Season">
          <Select
            value={year ?? ""}
            onChange={(event) => {
              setYear(Number(event.target.value));
              setMeetingKey(undefined);
              setSessionKey(undefined);
            }}
            disabled={years.isLoading}
          >
            {!years.data && <option value="">Loading…</option>}
            {years.data?.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Grand Prix">
          <Select
            value={meetingKey ?? ""}
            onChange={(event) => {
              setMeetingKey(Number(event.target.value));
              setSessionKey(undefined);
            }}
            disabled={!meetings.data || meetings.data.length === 0}
          >
            {!meetings.data && <option value="">Loading…</option>}
            {meetings.data?.map((meeting) => (
              <option key={meeting.meeting_key} value={meeting.meeting_key}>
                {meeting.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Session">
          <Select
            value={sessionKey ?? ""}
            onChange={(event) => setSessionKey(Number(event.target.value))}
            disabled={!sessions.data || sessions.data.length === 0}
          >
            {!sessions.data && <option value="">Loading…</option>}
            {sessions.data?.map((session) => (
              <option key={session.session_key} value={session.session_key}>
                {session.name} · {session.session_type}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-zinc-500">
          {selectedMeeting
            ? `${selectedMeeting.circuit_short_name} · ${selectedMeeting.country_name} · ${selectedMeeting.date_start.slice(0, 10)}`
            : "Pick a season, Grand Prix and session."}
        </p>
        <Button onClick={open} disabled={sessionKey === undefined}>
          {years.isLoading || meetings.isFetching || sessions.isFetching ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowRight className="h-4 w-4" />
          )}
          Open session
        </Button>
      </div>
    </div>
  );
}
