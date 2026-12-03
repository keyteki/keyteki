export const formatTime = (seconds, hours = false) => {
    const whole = Math.max(0, seconds);
    const pad = (value) => String(value).padStart(2, '0');
    const rest = `${pad(Math.floor(whole / 60) % 60)}:${pad(whole % 60)}`;
    return hours || whole >= 3600 ? `${Math.floor(whole / 3600)}:${rest}` : rest;
};

export const timeOf = (date) => (date ? new Date(date).getTime() : undefined);
