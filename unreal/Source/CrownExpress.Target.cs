using UnrealBuildTool;

public class CrownExpressTarget : TargetRules
{
    public CrownExpressTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.V5;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("CrownExpress");
    }
}
