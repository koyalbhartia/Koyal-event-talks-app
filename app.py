from flask import Flask, jsonify, render_template, send_from_directory
import requests
from bs4 import BeautifulSoup
import os

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/release-notes")
def get_release_notes():
    try:
        # Fetch the feed from GCP
        response = requests.get(FEED_URL, timeout=15)
        if response.status_code != 200:
            return jsonify({
                "status": "error",
                "message": f"Failed to fetch release notes feed. HTTP Status: {response.status_code}"
            }), 502

        # Parse the XML feed using BeautifulSoup
        soup = BeautifulSoup(response.content, "xml")
        entries = soup.find_all("entry")
        
        parsed_notes = []
        
        for entry in entries:
            # Extract standard metadata
            title = entry.find("title").text.strip() if entry.find("title") else "Unknown Date"
            entry_id = entry.find("id").text.strip() if entry.find("id") else ""
            updated = entry.find("updated").text.strip() if entry.find("updated") else ""
            
            link_elem = entry.find("link", rel="alternate") or entry.find("link")
            link = link_elem["href"].strip() if (link_elem and link_elem.has_attr("href")) else ""
            
            content_elem = entry.find("content")
            if not content_elem:
                continue
                
            content_html = content_elem.text
            content_soup = BeautifulSoup(content_html, "html.parser")
            
            # Segment content by <h3> headers
            current_type = "Update"
            current_elements = []
            sub_entries = []
            
            # We want to traverse child elements of the parsed content
            # To handle text strings and actual elements, we look at content_soup.contents
            for child in content_soup.contents:
                # If it's a NavigableString, it won't have a name
                name = getattr(child, "name", None)
                if name == "h3":
                    if current_elements:
                        # Serialize grouped elements
                        body_html = "".join(str(el) for el in current_elements)
                        body_text = BeautifulSoup(body_html, "html.parser").get_text(separator=" ").strip()
                        sub_entries.append({
                            "type": current_type,
                            "body_html": body_html,
                            "body_text": body_text
                        })
                        current_elements = []
                    current_type = child.get_text().strip()
                elif name is not None or (isinstance(child, str) and child.strip()):
                    current_elements.append(child)
            
            # Add the final section
            if current_elements:
                body_html = "".join(str(el) for el in current_elements)
                body_text = BeautifulSoup(body_html, "html.parser").get_text(separator=" ").strip()
                sub_entries.append({
                    "type": current_type,
                    "body_html": body_html,
                    "body_text": body_text
                })
            
            # Fallback if no <h3> split happened
            if not sub_entries and content_html.strip():
                body_text = content_soup.get_text(separator=" ").strip()
                sub_entries.append({
                    "type": "Update",
                    "body_html": content_html,
                    "body_text": body_text
                })
                
            # Flatten everything into individual items
            for idx, sub in enumerate(sub_entries):
                parsed_notes.append({
                    "id": f"{entry_id}_{idx}",
                    "date": title,
                    "updated_raw": updated,
                    "link": link,
                    "type": sub["type"],
                    "content_html": sub["body_html"],
                    "content_text": sub["body_text"]
                })
                
        return jsonify({
            "status": "success",
            "count": len(parsed_notes),
            "data": parsed_notes
        })
        
    except requests.exceptions.RequestException as e:
        return jsonify({
            "status": "error",
            "message": f"Network error fetching release notes: {str(e)}"
        }), 503
    except Exception as e:
        return jsonify({
            "status": "error",
            "message": f"Internal server error while parsing release notes: {str(e)}"
        }), 500

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
