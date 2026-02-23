import { NextResponse } from 'next/server';
import Parser from 'rss-parser';

const parser = new Parser({
  customFields: {
    item: [
      ['content:encoded', 'contentEncoded'],
      ['media:content', 'mediaContent'],
    ],
  },
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const url = searchParams.get('url');

  if (!url) {
    return NextResponse.json({ error: 'URL is required' }, { status: 400 });
  }

  try {
    const feed = await parser.parseURL(url);
    
    // Enhance items with image extraction and better content
    const enhancedItems = feed.items.map(item => {
      let thumbnail = '';
      
      // Try enclosure
      if (item.enclosure && item.enclosure.url && item.enclosure.type?.startsWith('image/')) {
        thumbnail = item.enclosure.url;
      }
      
      // Try media:content (common in some feeds)
      const mediaContent = (item as any).mediaContent;
      if (!thumbnail && mediaContent) {
        thumbnail = mediaContent.$.url;
      }

      // Use contentEncoded if available as it often contains the full article
      const content = (item as any).contentEncoded || item.content || item.contentSnippet || '';
      
      // Try to parse from content
      if (!thumbnail && content) {
        const imgMatch = content.match(/<img[^>]+src="([^">]+)"/);
        if (imgMatch) thumbnail = imgMatch[1];
      }

      return {
        ...item,
        content,
        thumbnail
      };
    });

    return NextResponse.json({
      ...feed,
      items: enhancedItems
    });
  } catch (error: any) {
    console.error('RSS Parsing Error:', error);
    return NextResponse.json({ error: 'Failed to parse RSS feed: ' + error.message }, { status: 500 });
  }
}
