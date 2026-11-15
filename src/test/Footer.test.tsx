import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Footer } from "@/components/shared/Footer";
import { I18nProvider } from "@/i18n";

function renderWithI18n(ui: React.ReactElement) {
  return render(<I18nProvider>{ui}</I18nProvider>);
}

describe("Footer component", () => {
  it("renders the Vibe Forge link directed to https://vibe-forge.in/", () => {
    renderWithI18n(<Footer />);

    const link = screen.getByRole("link", { name: /Built for Vibe Forge by Harsh Jain/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute("href", "https://vibe-forge.in/");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("renders the directory copyright info and attribution", () => {
    renderWithI18n(<Footer />);

    const footer = screen.getByRole("contentinfo");
    expect(footer).toBeInTheDocument();
    expect(footer.textContent).toMatch(/Hyperlocal Business Directory/i);
    expect(footer.textContent).toMatch(/Built for Vibe Forge by Harsh Jain/i);
  });

  it("applies custom className and hideBorder prop properly", () => {
    const { container, rerender } = renderWithI18n(<Footer className="custom-test-class" />);
    const footerEl = container.querySelector("footer");
    expect(footerEl).toHaveClass("custom-test-class");
    expect(footerEl).toHaveClass("border-t");

    rerender(
      <I18nProvider>
        <Footer hideBorder />
      </I18nProvider>
    );
    expect(footerEl).not.toHaveClass("border-t");
  });
});
