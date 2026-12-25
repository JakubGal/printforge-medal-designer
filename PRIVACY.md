# PrintForge privacy and local data

This document describes the current static/local-first release. Update it with
the final operator identity, contact address, domain, jurisdiction, retention,
and any analytics before publishing it as a legal privacy notice.

## Static website

The static PrintForge site does not require an account and has no analytics,
advertising tracker, order system, or project-sync backend. Medal projects,
filament inventory, preferences, and imported artwork are stored in the
visitor's browser using IndexedDB/localStorage. Editing, image cleanup,
segmentation, geometry, pricing, checks, and exports run on the visitor's
device.

Clearing site data can erase locally stored projects. Export project JSON for a
portable backup. Browser storage belongs to the exact origin, so data does not
automatically move between localhost, a preview hostname, and the final domain.

## Trailtile and public map services

Trailtile reads the file of a run in the visitor's browser and does not send it
anywhere. The current map and the chosen language are kept in localStorage. A
link that a visitor shares contains the route and the texts of the map. They
stand after the `#`, so browsers do not send them to the web server.

To draw a real place, the browser asks public services directly. Each of them
sees the visitor's IP address, the address of the PrintForge site, and this:

| Service | What it is asked |
| --- | --- |
| OpenFreeMap, Mapterhorn, Terrain Tiles on Amazon S3 | the map and the heights of the area that is shown |
| Photon, Nominatim | the words typed into the search, with the rough position of the map; Nominatim also tells the country of a rounded position, to suggest a flag |
| Valhalla, BRouter, OSRM | the points of a route that is drawn on the map, so that it can follow real paths |
| Waymarked Trails | the area or the name for which marked trails are looked up |

These services are run by other people and have privacy terms of their own.

## Local/desktop AI companion

The optional Windows local-image companion is started only after the user asks
to create an image. Prompts and results stay between the local browser app and a
loopback service on that computer. The remote static website cannot silently
install or launch this companion.

## Optional managed AI

Managed OpenAI image or medal planning is disabled in the static release. If a
future operator enables it, the UI must disclose what prompt data is sent, to
which processor, for what purpose, and for how long it is retained. Provider
credentials must remain on the server; users must never paste API keys into the
browser app.

## User choices

Users can export their project, remove individual projects through future data
controls, or clear the site's storage through browser settings. A public launch
should add a visible in-product data-management action and operator contact
before account, analytics, cloud sync, quotes, or ordering features are enabled.
