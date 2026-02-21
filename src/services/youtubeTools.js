// ── Tool declarations for YouTube chat tools ──────────────────────────────────

export const YOUTUBE_TOOL_DECLARATIONS = [
  {
    name: 'generateImage',
    description:
      'Generate an image from a text prompt. Optionally uses an anchor image that the user has dragged into the chat. ' +
      'Call this when the user asks to generate, create, or make an image.',
    parameters: {
      type: 'OBJECT',
      properties: {
        prompt: {
          type: 'STRING',
          description: 'Detailed text description of the image to generate.',
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'plot_metric_vs_time',
    description:
      'Plot any numeric field (view_count, like_count, comment_count, duration_seconds, etc.) vs time ' +
      'for the loaded YouTube channel videos. Call this when the user asks to plot, chart, graph, or ' +
      'visualize a metric over time.',
    parameters: {
      type: 'OBJECT',
      properties: {
        metric: {
          type: 'STRING',
          description:
            'The exact field name to plot. Must be one of the numeric fields in the JSON data: ' +
            'view_count, like_count, comment_count, duration_seconds.',
        },
        title: {
          type: 'STRING',
          description: 'Optional chart title.',
        },
      },
      required: ['metric'],
    },
  },
  {
    name: 'play_video',
    description:
      'Show a clickable video card for a YouTube video from the loaded channel data. ' +
      'Use when the user asks to play, open, show, or watch a video. ' +
      'The user can reference a video by title keyword (e.g. "the asbestos video"), ' +
      'ordinal position (e.g. "the first video", "the third video"), ' +
      'or by a ranking criterion (e.g. "most viewed", "most liked").',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'Keyword or phrase from the video title or description to search for.',
        },
        index: {
          type: 'NUMBER',
          description: 'Zero-based index of the video (0 = first, 1 = second, etc.).',
        },
        sort_by: {
          type: 'STRING',
          description:
            'Sort videos by this field and return the top one. ' +
            'Use "view_count" for most viewed, "like_count" for most liked, etc.',
        },
      },
    },
  },
  {
    name: 'compute_stats_json',
    description:
      'Compute mean, median, standard deviation, min, and max for any numeric field in the loaded ' +
      'YouTube channel JSON data. Call this when the user asks for statistics, average, distribution, ' +
      'or summary of a numeric column such as view_count, like_count, comment_count, or duration_seconds.',
    parameters: {
      type: 'OBJECT',
      properties: {
        field: {
          type: 'STRING',
          description:
            'The numeric field to compute stats for. Must be one of: ' +
            'view_count, like_count, comment_count, duration_seconds.',
        },
      },
      required: ['field'],
    },
  },
];

// ── Client-side tool executor (synchronous — generateImage handled separately) ─

const resolveField = (jsonData, field) => {
  if (!jsonData.length) return field;
  const keys = Object.keys(jsonData[0]);
  if (keys.includes(field)) return field;
  const norm = (s) => s.toLowerCase().replace(/[\s_-]+/g, '');
  return keys.find((k) => norm(k) === norm(field)) || field;
};

export const executeYoutubeTool = (toolName, args, jsonData) => {
  switch (toolName) {
    case 'compute_stats_json': {
      const field = resolveField(jsonData, args.field);
      const values = jsonData
        .map((v) => parseFloat(v[field]))
        .filter((v) => !isNaN(v));
      if (!values.length)
        return { error: `No numeric data found for field "${field}". Available fields: ${Object.keys(jsonData[0] || {}).join(', ')}` };
      const sorted = [...values].sort((a, b) => a - b);
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const median =
        sorted.length % 2 === 0
          ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
          : sorted[Math.floor(sorted.length / 2)];
      const std = Math.sqrt(
        values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length
      );
      return {
        field,
        count: values.length,
        mean: +mean.toFixed(2),
        median: +median.toFixed(2),
        std: +std.toFixed(2),
        min: sorted[0],
        max: sorted[sorted.length - 1],
      };
    }

    case 'plot_metric_vs_time': {
      const field = resolveField(jsonData, args.metric);
      const chartData = jsonData
        .filter((v) => v[field] !== undefined && v.published_at)
        .map((v) => ({
          date: v.published_at.slice(0, 10),
          value: parseFloat(v[field]) || 0,
          title: v.title,
        }))
        .sort((a, b) => new Date(a.date) - new Date(b.date));

      if (!chartData.length)
        return { error: `No data found for field "${field}".` };

      return {
        _chartType: 'metric_vs_time',
        metric: field,
        title: args.title || `${field} over time`,
        data: chartData,
      };
    }

    case 'play_video': {
      const { query, index, sort_by } = args;
      let video;

      if (sort_by) {
        const field = resolveField(jsonData, sort_by);
        video = [...jsonData].sort(
          (a, b) => (parseFloat(b[field]) || 0) - (parseFloat(a[field]) || 0)
        )[0];
      } else if (index !== undefined) {
        video = jsonData[Math.max(0, Math.round(index))];
      } else if (query) {
        const q = query.toLowerCase();
        video =
          jsonData.find((v) => v.title.toLowerCase().includes(q)) ||
          jsonData.find((v) => (v.description || '').toLowerCase().includes(q));
      }

      if (!video) return { error: 'Video not found. Try a different search term or index.' };

      return {
        _chartType: 'video_card',
        title: video.title,
        thumbnail: video.thumbnail,
        url: video.url,
        view_count: video.view_count,
        like_count: video.like_count,
        duration: video.duration,
        published_at: video.published_at?.slice(0, 10),
      };
    }

    default:
      return { error: `Unknown tool: ${toolName}` };
  }
};
