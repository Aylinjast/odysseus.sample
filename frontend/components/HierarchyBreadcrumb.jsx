"use client";

import Link from "next/link";
import Icon from "./Icon";

// Accessible hierarchical breadcrumb: Organization -> Department -> Team.
// Directional chevron mirrors automatically in RTL via `.icon--directional`.
export default function HierarchyBreadcrumb({ items = [] }) {
  if (items.length === 0) return null;

  return (
    <nav className="breadcrumb" aria-label="Breadcrumb">
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={item.href || item.label} className="inline-stack">
            {idx > 0 && (
              <span className="breadcrumb__sep" aria-hidden="true">
                <Icon name="chevronRight" />
              </span>
            )}
            {isLast || !item.href ? (
              <span className="breadcrumb__current" aria-current="page">
                {item.label}
              </span>
            ) : (
              <Link href={item.href} className="breadcrumb__link">
                {item.label}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}
